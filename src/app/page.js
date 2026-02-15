"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Button,
  ButtonSet,
  DataTable,
  ComposedModal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Table,
  TableHead,
  TableRow,
  TableHeader,
  TableBody,
  TableCell,
  InlineLoading,
  ToastNotification,
} from "@carbon/react";

const STATUS_TABS = [
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Discarded" },
];

function getAccessToken() {
  const idMatch = document.cookie.match(/(?:^|; )id_token_ui=([^;]+)/);
  return idMatch ? decodeURIComponent(idMatch[1]) : "";
}

function formatViennaTime(epochSeconds) {
  if (!epochSeconds) return "";
  const date = new Date(Number(epochSeconds) * 1000);
  return new Intl.DateTimeFormat("de-AT", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Vienna",
  }).format(date);
}

function truncateText(text, maxLength = 100) {
  if (!text) return "";
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

function toEpochSeconds(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function compareStoriesDesc(a, b) {
  const aPrimary = toEpochSeconds(a?.created_at || a?.updated_at);
  const bPrimary = toEpochSeconds(b?.created_at || b?.updated_at);
  if (aPrimary !== bPrimary) return bPrimary - aPrimary;

  const aUpdated = toEpochSeconds(a?.updated_at);
  const bUpdated = toEpochSeconds(b?.updated_at);
  if (aUpdated !== bUpdated) return bUpdated - aUpdated;

  const aId = String(a?.story_id || "");
  const bId = String(b?.story_id || "");
  if (aId === bId) return 0;
  return bId.localeCompare(aId);
}

function normalizeStories(items) {
  const arr = Array.isArray(items) ? [...items] : [];
  arr.sort(compareStoriesDesc);
  return arr.slice(0, 50);
}

function buildRows(items) {
  const arr = Array.isArray(items) ? items : [];
  return arr.slice(0, 50).map((item) => ({
    id: item.story_id,
    story_id: item.story_id,
    user_id: item.user_id,
    created_at: formatViennaTime(item.created_at),
    updated_at: formatViennaTime(item.updated_at),
    text: truncateText(item.text),
  }));
}

export default function Home() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rawByStatus, setRawByStatus] = useState({});
  const [selectedStory, setSelectedStory] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const headers = useMemo(
    () => [
      { key: "user_id", header: "User" },
      { key: "created_at", header: "Created" },
      { key: "updated_at", header: "Updated" },
      { key: "text", header: "Text" },
    ],
    [],
  );

  const currentStatus = STATUS_TABS[activeIndex].key;
  const currentItems = useMemo(
    () => rawByStatus[currentStatus] || [],
    [rawByStatus, currentStatus],
  );
  const currentRows = useMemo(() => buildRows(currentItems), [currentItems]);

  const rawLookup = useMemo(() => {
    return currentItems.reduce((acc, item) => {
      acc[item.story_id] = item;
      return acc;
    }, {});
  }, [currentItems]);

  function moveSelectedStory(toStatus) {
    const story = selectedStory;
    if (!story) return;

    const nowEpoch = Math.floor(Date.now() / 1000);
    const storyId = story.story_id;

    setRawByStatus((prev) => {
      const fromStatus = "PENDING";
      const from = Array.isArray(prev[fromStatus]) ? prev[fromStatus] : [];
      const to = Array.isArray(prev[toStatus]) ? prev[toStatus] : [];

      const moved = {
        ...story,
        status: toStatus,
        updated_at: nowEpoch,
      };

      const nextFrom = from.filter((i) => i.story_id !== storyId);
      const nextTo = [moved, ...to.filter((i) => i.story_id !== storyId)];

      return {
        ...prev,
        [fromStatus]: normalizeStories(nextFrom),
        [toStatus]: normalizeStories(nextTo),
      };
    });
  }

  useEffect(() => {
    const status = STATUS_TABS[activeIndex].key;
    const token = getAccessToken();
    if (!token) {
      setError("Missing access token. Please log in again.");
      setToast({
        kind: "error",
        title: "Authentication",
        subtitle: "Missing access token. Please log in again.",
      });
      return;
    }

    setLoading(true);
    setError("");
    fetch(`https://api.typisch.top/stories?status=${status}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Request failed (${res.status})`);
        }
        return data;
      })
      .then((data) => {
        const items = Array.isArray(data.items) ? data.items : [];
        setRawByStatus((prev) => ({ ...prev, [status]: normalizeStories(items) }));
      })
      .catch((err) => {
        setError(err.message || "Failed to load stories.");
        setToast({
          kind: "error",
          title: "Load failed",
          subtitle: err.message || "Failed to load stories.",
        });
      })
      .finally(() => setLoading(false));
  }, [activeIndex]);

  return (
    <div style={{ padding: "2rem" }}>
      <h1 style={{ marginBottom: "1rem" }}>Stories: {currentRows.length}</h1>
      <ButtonSet style={{ marginBottom: "1rem" }}>
        {STATUS_TABS.map((tab, idx) => (
          <Button
            key={tab.key}
            kind={idx === activeIndex ? "primary" : "secondary"}
            onClick={() => setActiveIndex(idx)}
          >
            {tab.label}
          </Button>
        ))}
      </ButtonSet>

      {loading ? (
        <InlineLoading description="Loading stories..." />
      ) : currentRows.length === 0 ? (
        <div>
          <p>No stories found.</p>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: "12px" }}>
            {JSON.stringify(rawByStatus[currentStatus] || [], null, 2)}
          </pre>
        </div>
      ) : (
        <DataTable rows={currentRows} headers={headers}>
          {({ rows, headers, getHeaderProps, getRowProps }) => (
            <Table>
              <TableHead>
                <TableRow>
                  {headers.map((header) => {
                    const headerProps = getHeaderProps({ header });
                    const { key, ...rest } = headerProps;
                    return (
                      <TableHeader key={key || header.key} {...rest}>
                        {header.header}
                      </TableHeader>
                    );
                  })}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => {
                  const rowProps = getRowProps({ row });
                  const { key, ...rest } = rowProps;
                  return (
                    <TableRow key={key || row.id} {...rest}>
                      {row.cells.map((cell) => (
                        <TableCell key={cell.id}>
                          {cell.info.header === "text" ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStory(rawLookup[row.id] || null);
                                setModalOpen(true);
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                padding: 0,
                                color: "#0f62fe",
                                cursor: "pointer",
                                textAlign: "left",
                                fontSize: "0.9rem",
                              }}
                            >
                              {cell.value}
                            </button>
                          ) : (
                            cell.value
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </DataTable>
      )}

      <ComposedModal open={modalOpen} onClose={() => setModalOpen(false)}>
        <ModalHeader
          title="Story details"
          buttonOnClick={() => setModalOpen(false)}
        />
        <ModalBody>
          <div style={{ display: "grid", gap: "0.5rem" }}>
            <div>
              <strong>Story ID:</strong> {selectedStory?.story_id || ""}
            </div>
            <div>
              <strong>Created:</strong> {formatViennaTime(selectedStory?.created_at)}
            </div>
            <div>
              <strong>Updated:</strong> {formatViennaTime(selectedStory?.updated_at)}
            </div>
            <div>
              <strong>User:</strong> {selectedStory?.user_id || ""}
            </div>
            <div>
              <strong>Text:</strong>
            </div>
            <div style={{ whiteSpace: "pre-wrap" }}>{selectedStory?.text || ""}</div>
          </div>
        </ModalBody>
        <ModalFooter>
          {currentStatus === "PENDING" && (
            <>
              <Button
                kind="secondary"
                disabled={actionLoading}
                onClick={async () => {
                  if (!selectedStory) return;
                  const token = getAccessToken();
                  if (!token || actionLoading) return;
                  setActionLoading(true);
                  try {
                    const res = await fetch(
                      `https://api.typisch.top/stories/${selectedStory.story_id}/decline`,
                      {
                        method: "POST",
                        headers: {
                          Authorization: `Bearer ${token}`,
                        },
                      },
                    );
                    if (!res.ok) {
                      const data = await res.json().catch(() => ({}));
                      throw new Error(data.error || `Request failed (${res.status})`);
                    }

                    moveSelectedStory("REJECTED");
                    setSelectedStory(null);
                    setModalOpen(false);
                  } catch (err) {
                    setToast({
                      kind: "error",
                      title: "Decline failed",
                      subtitle: err.message || "Failed to decline story.",
                    });
                  } finally {
                    setActionLoading(false);
                  }
                }}
              >
                Decline
              </Button>
              <Button
                kind="primary"
                disabled={actionLoading}
                onClick={async () => {
                  if (!selectedStory) return;
                  const token = getAccessToken();
                  if (!token || actionLoading) return;
                  setActionLoading(true);
                  try {
                    const res = await fetch(
                      `https://api.typisch.top/stories/${selectedStory.story_id}/approve`,
                      {
                        method: "POST",
                        headers: {
                          Authorization: `Bearer ${token}`,
                        },
                      },
                    );
                    if (!res.ok) {
                      const data = await res.json().catch(() => ({}));
                      throw new Error(data.error || `Request failed (${res.status})`);
                    }

                    moveSelectedStory("APPROVED");
                    setSelectedStory(null);
                    setModalOpen(false);
                  } catch (err) {
                    setToast({
                      kind: "error",
                      title: "Approve failed",
                      subtitle: err.message || "Failed to approve story.",
                    });
                  } finally {
                    setActionLoading(false);
                  }
                }}
              >
                Accept
              </Button>
            </>
          )}
        </ModalFooter>
      </ComposedModal>

      {toast && (
        <div
          style={{
            position: "fixed",
            right: "1rem",
            bottom: "1rem",
            zIndex: 9999,
          }}
        >
          <ToastNotification
            kind={toast.kind}
            title={toast.title}
            subtitle={toast.subtitle}
            timeout={5000}
            onCloseButtonClick={() => setToast(null)}
          />
        </div>
      )}
    </div>
  );
}
