import { useId, type ReactNode, type Ref } from "react";
import styles from "./Files.module.css";

interface Props {
  ref: Ref<HTMLDialogElement>;
  title: string;
  descriptionId?: string;
  onCancel(): void;
  children: ReactNode;
}

export function DialogSheet({ ref, title, descriptionId, onCancel, children }: Props) {
  const id = useId();
  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-labelledby={id}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== "Tab") return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>("input, button");
        const first = controls[0]!,
          last = controls[controls.length - 1]!;
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
    >
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}
