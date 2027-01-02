import { useId, useRef, useLayoutEffect, type ReactNode, type Ref } from "react";
import styles from "./Files.module.css";

interface Props {
  ref: Ref<HTMLDialogElement>;
  title: string;
  className?: string | undefined;
  focusTitle?: boolean;
  descriptionId?: string;
  onCancel(): void;
  children: ReactNode;
}

export function DialogSheet({
  ref,
  title,
  focusTitle,
  className = styles.sheet,
  descriptionId,
  onCancel,
  children,
}: Props) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (focusTitle) heading.current?.focus();
  }, [focusTitle]);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={id}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== "Tab") return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>(
          'input:enabled, button:enabled:not([tabindex="-1"])',
        );
        const first = controls[0]!,
          last = controls[controls.length - 1]!;
        if (
          event.target === (event.shiftKey ? first : last) ||
          (event.shiftKey && event.target instanceof HTMLHeadingElement)
        ) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
    >
      <h2 id={id} tabIndex={focusTitle ? -1 : undefined} ref={heading}>
        {title}
      </h2>
      {children}
    </dialog>
  );
}
