import { useState, useLayoutEffect, useRef } from "react";
import { create } from "zustand";
import { library } from "../stores/playback.ts";
import { present } from "../services/dom.ts";
import { Icon } from "./Shared.tsx";

type Request = {
  original: string;
  confirm: (name: string) => void;
  remove?: boolean;
};
const usePrompt = create<{ request: Request | null }>(() => ({
  request: null,
}));
export function requestName(
  confirm: Request["confirm"],
  original = "",
  remove = false,
) {
  usePrompt.setState({ request: { original, confirm, remove } });
}
export function PlaylistPrompt() {
  const request = usePrompt((s) => s.request);
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  useLayoutEffect(() => {
    if (!request) return;
    setText(request.original);
    const node = dialog.current!;
    present(node, node.querySelector("input"));
  }, [request]);
  if (!request) return null;
  const { original, remove, confirm } = request;
  const name = text.trim();
  const exists =
    name !== original && (name in library.lists || name === "Favourites");
  const close = () => dialog.current?.close();
  return (
    <dialog
      ref={dialog}
      id="playlist-prompt"
      aria-labelledby="prompt-title"
      onClose={() => usePrompt.setState({ request: null })}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!remove && (!name || exists)) return;
          close();
          confirm(remove ? original : name);
        }}
      >
        <div className="prompt-icon">
          <Icon name={remove ? "Remove" : "Playlists"} />
        </div>
        <h2 id="prompt-title">
          {remove
            ? "Delete “" + original + "”?"
            : original
              ? "Rename playlist"
              : "New playlist"}
        </h2>
        {remove ? (
          <p>Your songs will stay in Library.</p>
        ) : (
          <>
            <input
              type="text"
              aria-label="Playlist name"
              placeholder="Playlist name"
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoComplete="off"
              enterKeyHint="done"
            />
            {exists && <p role="alert">Choose a different name.</p>}
          </>
        )}
        <div className="bar">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            className={remove ? "destructive" : ""}
            disabled={!remove && (!name || exists)}
          >
            {remove ? "Delete" : original ? "Save" : "Create"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
