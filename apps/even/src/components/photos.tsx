"use client";

import { Camera, ChevronLeft, ChevronRight, ImagePlus, RotateCw, X } from "lucide-react";
import {
  type ChangeEvent,
  type Dispatch,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { LocalTime } from "@/components/local-time";
import { Problem } from "@/components/ui";
import { cn } from "@/lib/cn";
import { newId } from "@/lib/id";
import { nameOf } from "@/lib/names";
import { DID_NOT_UPLOAD, MAX_PHOTO_BYTES, MAX_PHOTOS, photoUrl } from "@/lib/photos";
import { shrinkPhoto } from "@/lib/shrink-photo";
import type { RouterOutputs } from "@/server/router";

type Entry = RouterOutputs["entry"]["read"];
type Person = RouterOutputs["people"]["list"]["people"][number];

/**
 * A photo on the expense form. It has no id until it has reached Even, no picture until the
 * browser has drawn its small copy, and a problem when it did not get there.
 */
export type FormPhoto = {
  key: string;
  id: string | null;
  src: string | null;
  problem?: string;
  /** It did not get there at least once. */
  hasFailed?: boolean;
};

/** The photos an expense already has, as its form starts with them. */
export const formPhotos = (entry?: Entry): FormPhoto[] =>
  (entry?.photos ?? []).map(({ id }) => ({ key: id, id, src: photoUrl(id, "tile") }));

/** How long one try to send a photo can take, in milliseconds. A phone can be on a slow line. */
const SEND_TIME = 180_000;

type Shrunk = Awaited<ReturnType<typeof shrinkPhoto>>;

/** What a photo picked here holds until it is taken off or the form goes. */
type Picked = {
  /** Stops the photo on its way to Even. */
  stop: AbortController;
  /** Over when the browser has drawn the photo again, or could not. */
  drawn: Promise<void>;
  /** The photo and its small copy as Even takes them, until they have arrived. */
  shrunk?: Shrunk;
  /** The browser's address of the small copy, which the tile shows. */
  src?: string;
};

function letGo({ stop, src }: Picked) {
  stop.abort();
  if (src) URL.revokeObjectURL(src);
}

/** A tile that adds photos: the whole square is the button of a file input inside it. */
const addTile =
  "flex aspect-square cursor-pointer flex-col items-center justify-center gap-0.5 rounded-control border border-edge bg-panel font-semibold text-sm leading-[1.2] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink has-[:focus-visible]:outline-offset-2";
/** A round mark on a photo. */
const mark = "grid size-6 place-items-center rounded-full bg-shade/62 text-on-photo";

/**
 * The button that tries again goes when its photo has arrived. The keyboard then stays on the
 * photo, where a press does nothing. On the cross, one press more would take the photo off.
 * The page stays where it is: the person can be reading another part of the form by then.
 */
const stayOnPhoto = (button: HTMLButtonElement) => () => {
  if (document.activeElement === button) button.parentElement?.focus({ preventScroll: true });
};

/**
 * A phone gives a tap that lands on nothing to the nearest button, and on a photo that is the
 * cross. So the photo takes each tap that misses the cross, and does nothing with it.
 */
const takeTap = () => {};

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
  // Photos are drawn one at a time, and sent one at a time: a phone opens one large picture
  // and not five, and the photos arrive in the order they were picked.
  const drawing = useRef(Promise.resolve());
  const sending = useRef(Promise.resolve());
  const picked = useRef(new Map<string, Picked>());
  /** When a cross last took a photo off, on the clock of the page's events. */
  const removedAt = useRef(Number.NEGATIVE_INFINITY);
  const failed = photos.find((photo) => photo.problem);
  const isSending = photos.some((photo) => !photo.id && !photo.problem);

  const change = (key: string, to: Partial<FormPhoto>) =>
    onPhotos((now) => now.map((one) => (one.key === key ? { ...one, ...to } : one)));

  // The form goes after a save, and when somebody leaves it.
  useEffect(() => {
    const all = picked.current;
    return () => {
      for (const photo of all.values()) letGo(photo);
      all.clear();
    };
  }, []);

  function add(files: File[]) {
    const room = MAX_PHOTOS - photos.length;
    setProblem(files.length > room ? `An expense can have ${MAX_PHOTOS} photos at most.` : null);
    for (const file of files.slice(0, room)) {
      const key = newId();
      drawing.current = drawing.current.then(() => draw(key, file));
      picked.current.set(key, { stop: new AbortController(), drawn: drawing.current });
      onPhotos((now) => [...now, { key, id: null, src: null }]);
      inTurn(key);
    }
  }

  /** Makes the photo and its small copy. The tile shows the small copy, never the file picked. */
  async function draw(key: string, file: File) {
    const photo = picked.current.get(key);
    // Somebody can take a photo off again before its turn comes, or while it is on its way.
    if (!photo || photo.stop.signal.aborted) return;
    const shrunk = await shrinkPhoto(file).catch(() => null);
    if (photo.stop.signal.aborted) return;
    if (!shrunk || shrunk.photo.size > MAX_PHOTO_BYTES) {
      remove(key);
      setProblem(
        shrunk
          ? "That photo is too big. Use another one."
          : "Even cannot open that file. Use a JPEG or PNG photo.",
      );
      return;
    }
    photo.shrunk = shrunk;
    photo.src = URL.createObjectURL(shrunk.tile);
    change(key, { src: photo.src });
  }

  /** Whatever happens to one photo, the next one gets its turn. */
  function inTurn(key: string) {
    sending.current = sending.current.then(() => send(key)).catch(() => {});
  }

  async function send(key: string) {
    const photo = picked.current.get(key);
    await photo?.drawn;
    if (!photo?.shrunk || photo.stop.signal.aborted) return;
    const result = await upload(photo.shrunk, photo.stop.signal);
    if (photo.stop.signal.aborted) return;
    // A photo that did not get there stays, with what it takes to try again.
    if ("problem" in result) return change(key, { problem: result.problem, hasFailed: true });
    photo.shrunk = undefined;
    change(key, { id: result.id });
  }

  async function upload(
    { photo, tile }: Shrunk,
    stop: AbortSignal,
  ): Promise<{ id: string } | { problem: string }> {
    const body = new FormData();
    body.set("groupId", groupId);
    body.set("photo", photo);
    body.set("tile", tile);
    // A lost connection and a failure on Even's side are often over a moment later, so
    // those get a second try.
    for (const isLastTry of [false, true]) {
      try {
        const response = await fetch("/api/photos", { method: "POST", body, signal: within(stop) });
        if (response.status < 500) {
          const answer = (await response.json()) as { id?: string; message?: string };
          if (response.ok && answer.id) return { id: answer.id };
          // When Even refuses a photo, it says why.
          return { problem: answer.message ?? DID_NOT_UPLOAD };
        }
      } catch {}
      if (stop.aborted || isLastTry) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return { problem: DID_NOT_UPLOAD };
  }

  function retry(key: string) {
    change(key, { problem: undefined });
    inTurn(key);
  }

  function remove(key: string) {
    const photo = picked.current.get(key);
    if (photo) letGo(photo);
    picked.current.delete(key);
    onPhotos((now) => now.filter((one) => one.key !== key));
    // What the field said was about the photos as they were.
    setProblem(null);
  }

  /** Takes what was picked. The same file can be picked again after it was taken off. */
  const onPick = ({ target }: ChangeEvent<HTMLInputElement>) => {
    add([...(target.files ?? [])]);
    target.value = "";
  };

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
      {/* Four to a row on a narrow phone: on a smaller photo the cross would reach the middle. */}
      <ul className="grid grid-cols-4 gap-2.5 min-[360px]:grid-cols-5">
        {photos.map((photo, index) => (
          <li
            key={photo.key}
            // Not a stop for the Tab key: see `stayOnPhoto`.
            tabIndex={-1}
            aria-label={`Photo ${index + 1}`}
            className="relative isolate aspect-square overflow-hidden rounded-control bg-sunk"
          >
            {photo.src && (
              // biome-ignore lint/performance/noImgElement: a photo is read with the person's session, which Next's image service does not have
              <img
                src={photo.src}
                alt=""
                className={cn("size-full object-cover", !photo.id && "opacity-45")}
              />
            )}
            {!photo.id && !photo.problem && (
              <span className="absolute inset-x-2 bottom-2 h-1 rounded-full bg-shade/40">
                <span className="block h-full w-3/5 rounded-full bg-on-photo motion-safe:animate-pulse" />
                <span className="sr-only">Photo {index + 1} is on its way to Even.</span>
              </span>
            )}
            {photo.hasFailed && !photo.id ? (
              <button
                ref={stayOnPhoto}
                type="button"
                aria-label={`Try photo ${index + 1} again`}
                // It stays while the photo is on its way again, and so does the keyboard. A
                // second press then does nothing, and cannot land on the cross.
                aria-disabled={!photo.problem}
                onClick={() => photo.problem && retry(photo.key)}
                // The whole photo tries again. The cross lies over its corner, but not over this mark.
                className="absolute inset-0 flex items-end justify-center pb-1 -outline-offset-2"
              >
                {photo.problem && (
                  <span className={cn(mark, "relative z-10")}>
                    <RotateCw aria-hidden="true" strokeWidth={2.5} className="size-3.5" />
                  </span>
                )}
              </button>
            ) : (
              <span
                aria-hidden="true"
                onClick={takeTap}
                className="absolute inset-0 [-webkit-tap-highlight-color:transparent]"
              />
            )}
            <button
              type="button"
              aria-label={`Remove photo ${index + 1}`}
              onClick={({ timeStamp }) => {
                // The next photo slides under the finger, and a second quick tap is not for it.
                if (timeStamp - removedAt.current < 500) return;
                removedAt.current = timeStamp;
                // The cross goes with its photo, and the keyboard needs a place to be.
                flushSync(() => remove(photo.key));
                addInput.current?.focus();
              }}
              // Nothing brings back a photo that was taken off. So the area that takes it off
              // is the cross and the strip to the photo's corner, and never the photo's middle.
              className="absolute top-0 right-0 size-7 rounded-bl-xl pt-1 pr-1"
            >
              <span className={mark}>
                <X aria-hidden="true" strokeWidth={2.5} className="size-3.5" />
              </span>
            </button>
          </li>
        ))}
        {photos.length < MAX_PHOTOS && (
          <>
            {/* A phone's own picker may offer no camera. A mouse or trackpad comes with none. */}
            <li className="[@media(hover:hover)_and_(pointer:fine)]:hidden">
              <label className={addTile}>
                <Camera aria-hidden="true" className="size-[22px]" />
                <span>
                  Take<span className="sr-only"> a photo</span>
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={onPick}
                />
              </label>
            </li>
            <li>
              <label className={addTile}>
                <ImagePlus aria-hidden="true" className="size-[22px]" />
                <span>
                  Add<span className="sr-only"> photos</span>
                </span>
                <input
                  ref={addInput}
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={onPick}
                />
              </label>
            </li>
          </>
        )}
      </ul>
      {isSending && (
        <p role="status" className="text-muted text-sm">
          Photos are going up.
        </p>
      )}
      {/* A photo that did not upload keeps Save off, so the field says that first. */}
      {failed?.problem && <Problem>{failed.problem}</Problem>}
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
          const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (!by) return;
          // The strip would also move by itself when it has the keyboard, and skip a photo.
          event.preventDefault();
          show(shown + by);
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
