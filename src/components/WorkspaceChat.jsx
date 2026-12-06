import { useEffect, useRef, useState } from "react";
import { MessageCircle, RefreshCw, Send } from "lucide-react";
import { fetchWorkspaceMessages } from "../services/externalApi";
import { socket } from "../services/socketClient";

const initialHistory = {
  workspaceId: null,
  messages: [],
  isLoading: true,
  isLoadingOlder: false,
  error: "",
  hasMore: false,
  nextCursor: null,
};

function mergeMessages(current, incoming) {
  const messagesById = new Map(current.map((message) => [message.id, message]));

  for (const message of incoming) {
    if (message?.id) {
      messagesById.set(message.id, {
        ...messagesById.get(message.id),
        ...message,
      });
    }
  }

  return [...messagesById.values()].sort(
    (left, right) =>
      new Date(left.createdAt).getTime() -
      new Date(right.createdAt).getTime()
  );
}

function formatMessageTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Time unavailable";
  }

  return date.toLocaleString();
}

function WorkspaceChat({ workspaceId, currentUserId }) {
  const [history, setHistory] = useState(initialHistory);
  const [messageText, setMessageText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const workspaceIdRef = useRef(workspaceId);
  const isMountedRef = useRef(false);
  workspaceIdRef.current = workspaceId;

  useEffect(() => {
    let isActive = true;
    isMountedRef.current = true;

    const handleMessage = (message) => {
      if (message?.workspaceId !== workspaceId || !message.id) return;

      setHistory((previous) => {
        const current =
          previous.workspaceId === workspaceId
            ? previous
            : { ...initialHistory, workspaceId };

        return {
          ...current,
          messages: mergeMessages(current.messages, [message]),
        };
      });
    };

    socket.on("workspace:message", handleMessage);

    fetchWorkspaceMessages(workspaceId)
      .then((response) => {
        if (!Array.isArray(response?.messages)) {
          throw new Error("The workspace message response was invalid.");
        }

        if (!isActive) return;

        setHistory((previous) => {
          const current =
            previous.workspaceId === workspaceId
              ? previous
              : { ...initialHistory, workspaceId };

          return {
            ...current,
            workspaceId,
            messages: mergeMessages(current.messages, response.messages),
            isLoading: false,
            isLoadingOlder: false,
            error: "",
            hasMore: Boolean(response.hasMore),
            nextCursor: response.nextCursor || null,
          };
        });
      })
      .catch((error) => {
        if (!isActive) return;

        setHistory((previous) => {
          const current =
            previous.workspaceId === workspaceId
              ? previous
              : { ...initialHistory, workspaceId };

          return {
            ...current,
            workspaceId,
            isLoading: false,
            error: error.message || "Unable to load workspace messages.",
          };
        });
      });

    return () => {
      isActive = false;
      isMountedRef.current = false;
      socket.off("workspace:message", handleMessage);
    };
  }, [workspaceId, reloadKey]);

  const currentHistory =
    history.workspaceId === workspaceId
      ? history
      : { ...initialHistory, workspaceId };

  const loadEarlierMessages = async () => {
    if (
      !currentHistory.hasMore ||
      !currentHistory.nextCursor ||
      currentHistory.isLoadingOlder
    ) {
      return;
    }

    setHistory((previous) =>
      previous.workspaceId === workspaceId
        ? { ...previous, isLoadingOlder: true, error: "" }
        : previous
    );

    try {
      const response = await fetchWorkspaceMessages(workspaceId, {
        before: currentHistory.nextCursor,
      });

      if (!isMountedRef.current || workspaceIdRef.current !== workspaceId) {
        return;
      }

      setHistory((previous) => {
        if (previous.workspaceId !== workspaceId) return previous;

        return {
          ...previous,
          messages: mergeMessages(previous.messages, response.messages),
          isLoadingOlder: false,
          error: "",
          hasMore: Boolean(response.hasMore),
          nextCursor: response.nextCursor || null,
        };
      });
    } catch (error) {
      if (!isMountedRef.current || workspaceIdRef.current !== workspaceId) {
        return;
      }

      setHistory((previous) =>
        previous.workspaceId === workspaceId
          ? {
              ...previous,
              isLoadingOlder: false,
              error: error.message || "Unable to load earlier messages.",
            }
          : previous
      );
    }
  };

  const sendMessage = (event) => {
    event.preventDefault();
    const text = messageText.trim();

    if (!text || isSending) return;

    if (text.length > 1000) {
      setSendError("Messages must be 1,000 characters or fewer.");
      return;
    }

    if (!socket.connected) {
      setSendError("Chat is disconnected. Please reconnect and try again.");
      return;
    }

    setIsSending(true);
    setSendError("");

    try {
      socket.timeout(10000).emit(
        "workspace:message:send",
        { workspaceId, text },
        (timeoutError, response) => {
          if (
            !isMountedRef.current ||
            workspaceIdRef.current !== workspaceId
          ) {
            return;
          }

          setIsSending(false);

          if (timeoutError) {
            setSendError("The message could not be sent. Please try again.");
            return;
          }

          if (response?.error) {
            setSendError(response.error.message || "Unable to send message.");
            return;
          }

          if (!response?.data?.id) {
            setSendError("The message response was invalid.");
            return;
          }

          setHistory((previous) => {
            const current =
              previous.workspaceId === workspaceId
                ? previous
                : { ...initialHistory, workspaceId };

            return {
              ...current,
              workspaceId,
              messages: mergeMessages(current.messages, [response.data]),
            };
          });
          setMessageText("");
        }
      );
    } catch (error) {
      setIsSending(false);
      setSendError(error.message || "Unable to send message.");
    }
  };

  const retryHistory = () => {
    setHistory((previous) =>
      previous.workspaceId === workspaceId
        ? { ...previous, isLoading: true, error: "" }
        : previous
    );
    setReloadKey((key) => key + 1);
  };

  return (
    <section className="tasks-section workspace-chat" aria-labelledby="workspace-chat-title">
      <div className="tasks-section-heading">
        <div>
          <h2 id="workspace-chat-title">Workspace Chat</h2>
          <p>Talk with members of your current workspace.</p>
        </div>
        <MessageCircle size={18} aria-hidden="true" />
      </div>

      <div className="workspace-chat-history" aria-live="polite">
        {currentHistory.hasMore && (
          <button
            type="button"
            className="workspace-chat-load-older"
            onClick={loadEarlierMessages}
            disabled={currentHistory.isLoadingOlder}
          >
            {currentHistory.isLoadingOlder
              ? "Loading earlier messages..."
              : "Load earlier messages"}
          </button>
        )}

        {currentHistory.isLoading && currentHistory.messages.length === 0 && (
          <p className="workspace-chat-state" role="status">
            Loading messages...
          </p>
        )}

        {currentHistory.error && (
          <div className="workspace-chat-error" role="alert">
            <span>{currentHistory.error}</span>
            <button type="button" onClick={retryHistory}>
              <RefreshCw size={14} />
              Retry
            </button>
          </div>
        )}

        {!currentHistory.isLoading &&
          !currentHistory.error &&
          currentHistory.messages.length === 0 && (
            <p className="workspace-chat-state">
              No messages yet. Start the conversation.
            </p>
          )}

        {currentHistory.messages.length > 0 && (
          <ol className="workspace-chat-messages">
            {currentHistory.messages.map((message) => {
              const isOwnMessage = message.senderId === currentUserId;

              return (
                <li
                  className={`workspace-chat-message ${
                    isOwnMessage ? "is-own-message" : ""
                  }`}
                  key={message.id}
                >
                  <article className="workspace-chat-bubble">
                    <div className="workspace-chat-message-meta">
                      <strong>
                        {message.senderName}
                        {isOwnMessage ? " (You)" : ""}
                      </strong>
                      <time dateTime={message.createdAt}>
                        {formatMessageTime(message.createdAt)}
                      </time>
                    </div>
                    <p>{message.text}</p>
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {sendError && (
        <p className="workspace-chat-error" role="alert">
          {sendError}
        </p>
      )}

      <form className="workspace-chat-form" onSubmit={sendMessage}>
        <label className="visually-hidden" htmlFor="workspace-chat-message">
          Write a workspace message
        </label>
        <textarea
          id="workspace-chat-message"
          value={messageText}
          onChange={(event) => {
            setMessageText(event.target.value);
            setSendError("");
          }}
          placeholder="Write a message..."
          maxLength={1000}
          rows={2}
          disabled={isSending}
        />
        <button
          type="submit"
          className="primary-button"
          disabled={isSending || !messageText.trim()}
        >
          <Send size={15} />
          {isSending ? "Sending..." : "Send"}
        </button>
      </form>
    </section>
  );
}

export default WorkspaceChat;
