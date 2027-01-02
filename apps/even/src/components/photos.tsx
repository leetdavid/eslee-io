"use client";

import { Camera, ChevronLeft, ChevronRight, X } from "lucide-react";
import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { LocalTime } from "@/components/local-time";
import { Problem } from "@/components/ui";
import { cn } from "@/lib/cn";
import { newId } from "@/lib/id";
import { nameOf } from "@/lib/names";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, photoUrl } from "@/lib/photos";
import { shrinkPhoto } from "@/lib/shrink-photo";
import type { RouterOutputs } from "@/server/router";

type Entry = RouterOutputs["entry"]["read"];
type Person = RouterOutputs["people"]["list"]["people"][number];

/** A photo on the expense form. It has no id until it has reached Even. */
export type FormPhoto = { key: string; id: string | null; src: string };

/** The photos an expense already has, as its form starts with them. */
export const formPhotos = (entry?: Entry): FormPhoto[] =>
  (entry?.photos ?? []).map(({ id }) => ({ key: id, id, src: photoUrl(id, "tile") }));

/** How long one try to send a photo can take, in milliseconds. */
const SEND_TIME = 60_000;
const DID_NOT_UPLOAD = { problem: "That photo did not upload. Try again." };

/**
 * The photos of an expense on its form. A photo goes to Even when it is picked, and
 * becomes part of the expense when the form is saved.
 */
export function PhotosField(props: {
  groupId: string;
  photos: FormPhoto[];
  onPhotos: Dispatch<SetStateAction<FormPhoto[]>>;
}) {
  const { groupId, photos, onPhotos } = props;
  const [problem, setProblem] = useState<string | null>(null);
  const addInput = useRef<HTMLInputElement>(null);
  // Photos go to Even one at a time: they arrive in the order they were picked, and a
  // phone opens one large picture at a time, not five.
  const queue = useRef(Promise.resolve());
  // What each photo picked here holds until it is taken off or the form goes: the way to
  // stop it on its way to Even, and the browser's copy that its tile shows.
  const picked = useRef(new Map<string, { stop: AbortController; src: string }>());

  function letGo(key: string) {
    const photo = picked.current.get(key);
    if (!photo) return;
    photo.stop.abort();
    URL.revokeObjectURL(photo.src);
    picked.current.delete(key);
  }
  // The form goes after a save, and when somebody leaves it.
  useEffect(() => {
    const all = picked.current;
    return () => {
      for (const { stop, src } of all.values()) {
        stop.abort();
        URL.revokeObjectURL(src);
      }
      all.clear();
    };
  }, []);

  function add(files: File[]) {
    const room = MAX_PHOTOS - photos.length;
    setProblem(files.length > room ? `An expense can have ${MAX_PHOTOS} photos at most.` : null);
    for (const file of files.slice(0, room)) {
      const photo = { key: newId(), id: null, src: URL.createObjectURL(file) };
      const stop = new AbortController();
      picked.current.set(photo.key, { stop, src: photo.src });
      onPhotos((now) => [...now, photo]);
      // Whatever happens to one photo, the next one gets its turn.
      queue.current = queue.current.then(() => send(photo, file, stop.signal)).catch(() => {});
    }
  }

  async function send(photo: FormPhoto, file: File, stop: AbortSignal) {
    // Somebody can take a photo off again before its turn comes, or while it is on its way.
    if (stop.aborted) return;
    const result = await upload(file, stop);
    if (stop.aborted) return;
    if ("problem" in result) {
      remove(photo);
      setProblem(result.problem);
    } else {
      const { id } = result;
      onPhotos((now) => now.map((one) => (one.key === photo.key ? { ...one, id } : one)));
    }
  }

  async function upload(
    file: File,
    stop: AbortSignal,
  ): Promise<{ id: string } | { problem: string }> {
    const shrunk = await shrinkPhoto(file).catch(() => null);
    if (!shrunk) return { problem: "Even cannot open that file. Use a JPEG or PNG photo." };
    if (shrunk.photo.size > MAX_PHOTO_BYTES)
      return { problem: "That photo is too big. Use another one." };
    const body = new FormData();
    body.set("groupId", groupId);
    body.set("photo", shrunk.photo);
    body.set("tile", shrunk.tile);
    // A lost connection and a failure on Even's side are often over a moment later, so
    // those get a second try.
    for (const isLastTry of [false, true]) {
      try {
        const response = await fetch("/api/photos", { method: "POST", body, signal: within(stop) });
        if (response.status < 500) {
          const answer = (await response.json()) as { id?: string; message?: string };
          if (response.ok && answer.id) return { id: answer.id };
          // When Even refuses a photo, it says why.
          return answer.message ? { problem: answer.message } : DID_NOT_UPLOAD;
        }
      } catch {}
      if (stop.aborted || isLastTry) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return DID_NOT_UPLOAD;
  }

  function remove(photo: FormPhoto) {
    letGo(photo.key);
    onPhotos((now) => now.filter((one) => one.key !== photo.key));
  }

  return (
    // A fieldset grows to fit its longest word unless told otherwise.
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="sr-only">Photos</legend>
      <div className="flex items-baseline justify-between text-sm">
        <span aria-hidden="true" className="font-semibold">
          Photos
        </span>
        <span className="text-muted tabular-nums">
          {photos.length} of {MAX_PHOTOS}
        </span>
      </div>
      <ul className="grid grid-cols-5 gap-2.5">
        {photos.map((photo, index) => (
          <li
            key={photo.key}
            className="relative aspect-square overflow-hidden rounded-control bg-sunk"
          >
            {/* biome-ignore lint/performance/noImgElement: a photo is read with the person's session, which Next's image service does not have */}
            <img
              src={photo.src}
              alt=""
              className={cn("size-full object-cover", !photo.id && "opacity-45")}
            />
            {!photo.id && (
              <span className="absolute inset-x-2 bottom-2 h-1 rounded-full bg-shade/40">
                <span className="block h-full w-3/5 rounded-full bg-on-photo motion-safe:animate-pulse" />
                <span className="sr-only">Photo {index + 1} is on its way to Even.</span>
              </span>
            )}
            <button
              type="button"
              aria-label={`Remove photo ${index + 1}`}
              onClick={() => {
                // The cross goes with its photo, and the keyboard needs a place to be.
                flushSync(() => remove(photo));
                addInput.current?.focus();
              }}
              // The cross is small, and the area a finger can hit is not.
              className="absolute top-0 right-0 grid size-11 place-items-start justify-items-end p-1"
            >
              <span className="grid size-6 place-items-center rounded-full bg-shade/62 text-on-photo">
                <X aria-hidden="true" strokeWidth={2.5} className="size-3.5" />
              </span>
            </button>
          </li>
        ))}
        {photos.length < MAX_PHOTOS && (
          <li>
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-0.5 rounded-control border border-edge bg-panel font-semibold text-sm leading-[1.2] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink has-[:focus-visible]:outline-offset-2">
              <Camera aria-hidden="true" className="size-[22px]" />
              <span>
                Add<span className="sr-only"> a photo</span>
              </span>
              <input
                ref={addInput}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(event) => {
                  add([...(event.target.files ?? [])]);
                  // So that the same file can be picked again after it was taken off.
                  event.target.value = "";
                }}
              />
            </label>
          </li>
        )}
      </ul>
      {problem && <Problem>{problem}</Problem>}
    </fieldset>
  );
}

/**
 * Stops with `stop`, and by itself when a try has taken too long. Safari before 17.4 cannot
 * join two signals, and there only taking the photo off stops a try.
 */
const within = (stop: AbortSignal) =>
  "any" in AbortSignal ? AbortSignal.any([stop, AbortSignal.timeout(SEND_TIME)]) : stop;

/** A round button over an open photo. */
const chip = "grid size-10 flex-none place-items-center rounded-full bg-on-photo/16";

/** The photos on an expense's page. A tile opens its photo over the whole screen. */
export function PhotoTiles({ photos, people }: { photos: Entry["photos"]; people: Person[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  // The large photos wait for the first tap. A browser that has kept one asks Even about it
  // on each visit, and most visits open no photo.
  const [wasOpened, setWasOpened] = useState(false);
  const photo = photos[shown];
  const person = people.find((one) => one.id === photo?.memberId);
  const last = photos.length - 1;

  /** Shows a photo at once. A press counts from the photo that is shown, so two presses move two. */
  function show(index: number) {
    const { current } = strip;
    if (!current || index < 0 || index > last) return;
    setShown(index);
    current.scrollTo({ left: index * current.clientWidth, behavior: "instant" });
  }

  const step = (by: -1 | 1, label: string, Icon: typeof ChevronLeft) => {
    const isAtEnd = by === -1 ? shown === 0 : shown === last;
    return (
      <button
        type="button"
        aria-label={label}
        // Not `disabled`: that would drop the keyboard out of the dialog at the last photo.
        aria-disabled={isAtEnd}
        onClick={() => show(shown + by)}
        className={cn(chip, isAtEnd && "cursor-default opacity-35")}
      >
        <Icon aria-hidden="true" className="size-5" />
      </button>
    );
  };

  return (
    <>
      <ul className="mt-4 grid grid-cols-3 gap-2.5">
        {photos.map(({ id }, index) => (
          <li key={id}>
            <button
              type="button"
              aria-label={`Open photo ${index + 1} of ${photos.length}`}
              onClick={() => {
                setWasOpened(true);
                dialog.current?.showModal();
                show(index);
              }}
              className="block aspect-square w-full overflow-hidden rounded-control bg-sunk"
            >
              {/* biome-ignore lint/performance/noImgElement: a photo is read with the person's session, which Next's image service does not have */}
              <img src={photoUrl(id, "tile")} alt="" className="size-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        aria-label="Photos"
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") show(shown + 1);
          if (event.key === "ArrowLeft") show(shown - 1);
        }}
        className="m-0 h-dvh max-h-none w-screen max-w-none flex-col bg-shade text-on-photo open:flex [&_:focus-visible]:outline-on-photo"
      >
        <div className="grid flex-none grid-cols-[1fr_auto_1fr] items-center gap-2 px-5 pt-3.5 pb-2.5">
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
            className={chip}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
          <p aria-live="polite" className="text-center font-semibold tabular-nums">
            {shown + 1} of {photos.length}
          </p>
          {last > 0 && (
            <div className="flex justify-end gap-2">
              {step(-1, "Previous photo", ChevronLeft)}
              {step(1, "Next photo", ChevronRight)}
            </div>
          )}
        </div>
        <div
          ref={strip}
          // A swipe moves the strip by itself, and says here where it has come to.
          onScroll={({ currentTarget: { scrollLeft, clientWidth } }) =>
            setShown(Math.round(scrollLeft / clientWidth))
          }
          className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-contain [scrollbar-width:none]"
        >
          {photos.map(({ id }, index) => (
            <div key={id} className="relative h-full w-full flex-none snap-center">
              {wasOpened && (
                // biome-ignore lint/performance/noImgElement: a photo is read with the person's session, which Next's image service does not have
                <img
                  src={photoUrl(id)}
                  alt={`${index + 1} of ${photos.length}`}
                  loading="lazy"
                  className="absolute inset-0 size-full object-contain"
                />
              )}
            </div>
          ))}
        </div>
        <p className="flex-none px-5 pt-3.5 pb-[max(30px,env(safe-area-inset-bottom))] text-center text-on-photo/72 text-sm">
          {photo && (
            <>
              {person ? nameOf(person) : "Somebody"} added this on{" "}
              <LocalTime at={photo.at} dayOnly />
            </>
          )}
        </p>
      </dialog>
    </>
  );
}
