import { useEffect, useRef, useState } from "react";
import {
  FileText,
  LoaderCircle,
  MessageSquareText,
  Upload,
} from "lucide-react";
import {
  askDocumentQuestion,
  listTaskDocuments,
  uploadTaskDocument,
} from "../services/aiApi";
import "./document-qa.css";

const configuredPdfSize = Number(
  import.meta.env.VITE_PDF_MAX_SIZE_MB || 10
);
const PDF_MAX_SIZE_MB =
  Number.isFinite(configuredPdfSize) && configuredPdfSize > 0
    ? configuredPdfSize
    : 10;
const MAX_PDF_SIZE = PDF_MAX_SIZE_MB * 1024 * 1024;

function TaskDocuments({ taskId }) {
  const fileInputRef = useRef(null);
  const [documents, setDocuments] = useState([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(null);
  const [isLoadingDocuments, setIsLoadingDocuments] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isActive = true;

    listTaskDocuments(taskId)
      .then((loadedDocuments) => {
        if (!isActive) return;

        setDocuments(loadedDocuments);
        setSelectedDocumentId(loadedDocuments[0]?.id || "");
      })
      .catch((loadError) => {
        if (isActive) {
          setError(loadError.message || "Unable to load documents.");
        }
      })
      .finally(() => {
        if (isActive) setIsLoadingDocuments(false);
      });

    return () => {
      isActive = false;
    };
  }, [taskId]);

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setAnswer(null);

    if (file.type !== "application/pdf") {
      setError("Choose a PDF document.");
      return;
    }

    if (file.size > MAX_PDF_SIZE) {
      setError(`PDF documents cannot exceed ${PDF_MAX_SIZE_MB} MB.`);
      return;
    }

    setIsUploading(true);

    try {
      const document = await uploadTaskDocument(taskId, file);
      setDocuments((previous) => [document, ...previous]);
      setSelectedDocumentId(document.id);
    } catch (uploadError) {
      setError(uploadError.message || "Unable to upload the PDF.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleAsk = async (event) => {
    event.preventDefault();
    if (!selectedDocumentId || question.trim().length < 3) {
      setError("Select a document and enter a question.");
      return;
    }

    setError("");
    setAnswer(null);
    setIsAsking(true);

    try {
      const result = await askDocumentQuestion(
        taskId,
        selectedDocumentId,
        question.trim()
      );
      setAnswer(result);
    } catch (askError) {
      setError(askError.message || "Unable to answer the question.");
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <section className="document-qa" aria-label="PDF document questions">
      <div className="document-qa-heading">
        <div>
          <strong>
            <FileText size={15} />
            PDF documents
          </strong>
          <span>Upload a PDF and ask questions about it.</span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleUpload}
          hidden
        />
        <button
          type="button"
          className="document-upload-button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
        >
          {isUploading ? (
            <LoaderCircle size={15} className="document-spinner" />
          ) : (
            <Upload size={15} />
          )}
          {isUploading ? "Processing..." : "Upload PDF"}
        </button>
      </div>

      {isLoadingDocuments && (
        <p className="document-qa-state">Loading documents...</p>
      )}

      {!isLoadingDocuments && documents.length === 0 && (
        <p className="document-qa-state">
          No PDF documents uploaded for this task.
        </p>
      )}

      {documents.length > 0 && (
        <form className="document-question-form" onSubmit={handleAsk}>
          <label htmlFor={`document-select-${taskId}`}>
            Document
          </label>
          <select
            id={`document-select-${taskId}`}
            value={selectedDocumentId}
            onChange={(event) => {
              setSelectedDocumentId(event.target.value);
              setAnswer(null);
            }}
          >
            {documents.map((document) => (
              <option key={document.id} value={document.id}>
                {document.fileName} ({document.pageCount} pages)
              </option>
            ))}
          </select>

          <label htmlFor={`document-question-${taskId}`}>
            Ask a question
          </label>
          <textarea
            id={`document-question-${taskId}`}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="What does this document say about..."
            rows={3}
            maxLength={1000}
          />

          <button
            type="submit"
            className="document-question-button"
            disabled={isAsking || !selectedDocumentId}
          >
            {isAsking ? (
              <LoaderCircle size={15} className="document-spinner" />
            ) : (
              <MessageSquareText size={15} />
            )}
            {isAsking ? "Finding answer..." : "Ask document"}
          </button>
        </form>
      )}

      {error && <p className="document-qa-error">{error}</p>}

      {answer && (
        <div className="document-answer">
          <strong>Answer</strong>
          <p>{answer.answer}</p>

          {answer.sources?.length > 0 && (
            <div className="document-sources">
              <span>Sources</span>
              {answer.sources.map((source) => (
                <small key={`${source.documentName}-${source.pageNumber}`}>
                  {source.citation} {source.documentName}, page{" "}
                  {source.pageNumber}
                </small>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default TaskDocuments;
