import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { Document } from "../models/Document.js";
import { DocumentChunk } from "../models/DocumentChunk.js";
import { AppError } from "../utils/AppError.js";
import {
  generateEmbeddings,
  generateEmbedding,
  answerDocumentQuestion,
} from "./aiService.js";

function normalizePageText(text) {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function findChunkBoundary(text, targetLength) {
  const boundary = text.lastIndexOf("\n", targetLength);

  if (boundary >= targetLength * 0.6) return boundary + 1;

  const spaceBoundary = text.lastIndexOf(" ", targetLength);
  return spaceBoundary >= targetLength * 0.6
    ? spaceBoundary + 1
    : targetLength;
}

export function chunkText(text, chunkSize, overlap) {
  const normalized = normalizePageText(text);

  if (!normalized) return [];
  if (normalized.length <= chunkSize) return [normalized];

  const chunks = [];
  let start = 0;

  while (start < normalized.length) {
    const remaining = normalized.length - start;
    const targetLength = Math.min(chunkSize, remaining);
    const end =
      remaining <= chunkSize
        ? normalized.length
        : findChunkBoundary(normalized.slice(start), targetLength);
    const chunk = normalized.slice(start, start + end).trim();

    if (chunk) chunks.push(chunk);

    if (start + end >= normalized.length) break;

    start = Math.max(start + end - overlap, start + 1);
  }

  return chunks;
}

export function chunkDocumentPages(
  pages,
  chunkSize = env.PDF_CHUNK_SIZE,
  overlap = env.PDF_CHUNK_OVERLAP
) {
  const chunks = [];
  const normalizedPages = pages
    .map((page) => ({
      pageNumber: page.pageNumber,
      text: normalizePageText(page.text),
    }))
    .filter((page) => page.text);

  if (normalizedPages.length === 0) return chunks;

  let fullText = "";
  const pageRanges = [];

  for (const page of normalizedPages) {
    const start = fullText.length;
    fullText += `${start > 0 ? "\n" : ""}${page.text}`;
    pageRanges.push({
      pageNumber: page.pageNumber,
      start,
      end: fullText.length,
    });
  }

  const textChunks = chunkText(fullText, chunkSize, overlap);
  let searchCursor = 0;

  for (const text of textChunks) {
    let start = fullText.indexOf(text, searchCursor);

    if (start < 0) start = fullText.indexOf(text);
    if (start < 0) continue;

    const end = start + text.length;
    const pageNumbers = pageRanges
      .filter((range) => start < range.end && end > range.start)
      .map((range) => range.pageNumber);

    if (pageNumbers.length === 0) continue;

    chunks.push({
      text,
      pageNumber: pageNumbers[0],
      pageNumbers,
    });

    searchCursor = start + Math.max(1, text.length - overlap);
  }

  return chunks;
}

function getTextItem(item) {
  if (!("str" in item)) return "";

  const suffix = item.hasEOL ? "\n" : " ";
  return `${item.str}${suffix}`;
}

export async function extractPdfText(buffer) {
  let loadingTask;

  try {
    loadingTask = getDocument({
      data: new Uint8Array(buffer),
      disableFontFace: true,
      isEvalSupported: false,
      useSystemFonts: true,
      standardFontDataUrl: new URL(
        "../../node_modules/pdfjs-dist/standard_fonts/",
        import.meta.url
      ).href,
    });
    const pdf = await loadingTask.promise;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items.map(getTextItem).join("");

      pages.push({
        pageNumber,
        text: normalizePageText(text),
      });
    }

    const textPages = pages.filter((page) => page.text);

    if (textPages.length === 0) {
      throw new AppError(
        400,
        "EMPTY_PDF",
        "The PDF contains no extractable text"
      );
    }

    return {
      pages: textPages,
      pageCount: pdf.numPages,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;

    if (error?.name === "PasswordException") {
      throw new AppError(
        400,
        "ENCRYPTED_PDF",
        "Encrypted PDFs are not supported"
      );
    }

    throw new AppError(
      400,
      "INVALID_PDF",
      "The PDF could not be parsed or contains unsupported content"
    );
  } finally {
    if (loadingTask && loadingTask.destroy) {
      await loadingTask.destroy().catch(() => undefined);
    }
  }
}

export async function processTaskDocument({
  task,
  owner,
  fileName,
  fileBuffer,
}) {
  const extracted = await extractPdfText(fileBuffer);
  const chunks = chunkDocumentPages(extracted.pages);

  if (chunks.length === 0) {
    throw new AppError(
      400,
      "EMPTY_PDF",
      "The PDF contains no extractable text"
    );
  }

  const embeddings = await generateEmbeddings(
    chunks.map((chunk) => chunk.text)
  );

  if (embeddings.length !== chunks.length) {
    throw new AppError(
      502,
      "AI_INVALID_RESPONSE",
      "The embedding service returned an incomplete result"
    );
  }

  const document = await Document.create({
    task,
    owner,
    fileName,
    mimeType: "application/pdf",
    size: fileBuffer.length,
    fileData: fileBuffer,
    pageCount: extracted.pageCount,
    chunkCount: chunks.length,
    embeddingModel: env.OPENROUTER_EMBEDDING_MODEL,
    status: "processing",
  });

  try {
    await DocumentChunk.insertMany(
      chunks.map((chunk, chunkIndex) => ({
        document: document._id,
        task,
        owner,
        documentName: fileName,
        chunkIndex,
        text: chunk.text,
        pageNumber: chunk.pageNumber,
        pageNumbers: chunk.pageNumbers,
        embedding: embeddings[chunkIndex],
        embeddingModel: env.OPENROUTER_EMBEDDING_MODEL,
      }))
    );

    document.status = "ready";
    await document.save();

    return document;
  } catch (error) {
    await DocumentChunk.deleteMany({ document: document._id }).exec();
    await Document.deleteOne({ _id: document._id }).exec();
    throw error;
  }
}

export async function findAuthorizedDocument({
  documentId,
  taskId,
  owner,
}) {
  const document = await Document.findOne({
    _id: documentId,
    task: taskId,
    owner,
  })
    .select("-fileData")
    .exec();

  if (!document) {
    throw new AppError(
      404,
      "DOCUMENT_NOT_FOUND",
      "Document was not found"
    );
  }

  return {
    ...document.toJSON(),
    id: document._id.toString(),
  };
}

export async function retrieveDocumentChunks({
  question,
  owner,
  task,
  document,
  vectorIndexName = env.ATLAS_VECTOR_INDEX,
}) {
  if (!vectorIndexName) {
    throw new AppError(
      503,
      "VECTOR_SEARCH_NOT_CONFIGURED",
      "MongoDB Atlas Vector Search is not configured"
    );
  }

  const queryVector = await generateEmbedding(question);
  let matches;

  try {
    matches = await DocumentChunk.aggregate([
      {
        $vectorSearch: {
          index: vectorIndexName,
          path: "embedding",
          queryVector,
          numCandidates: env.VECTOR_NUM_CANDIDATES,
          limit: 5,
          filter: {
            owner: { $eq: new mongoose.Types.ObjectId(owner) },
            task: { $eq: new mongoose.Types.ObjectId(task) },
            document: { $eq: new mongoose.Types.ObjectId(document) },
          },
        },
      },
      {
        $project: {
          _id: 0,
          text: 1,
          documentName: 1,
          pageNumber: 1,
          pageNumbers: 1,
          chunkIndex: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ]);
  } catch {
    throw new AppError(
      503,
      "VECTOR_SEARCH_UNAVAILABLE",
      "MongoDB Atlas Vector Search is unavailable"
    );
  }

  return matches.filter(
    (match) => match.score >= env.VECTOR_SCORE_THRESHOLD
  );
}

export async function askAuthorizedDocumentQuestion({
  question,
  owner,
  task,
  document,
}) {
  const matches = await retrieveDocumentChunks({
    question,
    owner,
    task,
    document,
  });

  if (matches.length === 0) {
    return {
      answer:
        "I could not find relevant information in this document to answer that question.",
      sources: [],
      retrieved: false,
    };
  }

  const answer = await answerDocumentQuestion({
    question,
    chunks: matches,
  });

  return {
    answer,
    sources: buildSourceCitations(matches),
    retrieved: true,
  };
}

export function buildSourceCitations(chunks) {
  const sources = [];
  const seen = new Set();

  for (const chunk of chunks) {
    const key = `${chunk.documentName}:${chunk.pageNumber}:${chunk.chunkIndex}`;
    if (seen.has(key)) continue;

    seen.add(key);
    sources.push({
      citation: `[${sources.length + 1}]`,
      documentName: chunk.documentName,
      pageNumber: chunk.pageNumber,
      chunkIndex: chunk.chunkIndex,
    });
  }

  return sources;
}
