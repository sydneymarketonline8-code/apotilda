import type { ReactNode } from "react";
import { Breadcrumbs } from "./product-bits";

/** Plain content page (legal texts, help). Values not yet provided by the owner are marked visibly. */
export function TextPage({ title, intro, children, crumbs }: { title: string; intro?: ReactNode; children: ReactNode; crumbs?: { label: string; href?: string }[] }) {
  return (
    <div className="container-page py-6">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, ...(crumbs ?? []), { label: title }]} />
      <article className="prose-page mt-4">
        <h1>{title}</h1>
        {intro && <div className="lead">{intro}</div>}
        {children}
      </article>
    </div>
  );
}

/** Shows a configured value, or a highlighted TODO marker while the owner has not provided it. */
export function Cfg({ value }: { value: string }) {
  const todo = !value || /\bTODO\b/i.test(value);
  return todo ? <mark className="todo">[TODO: to be supplied by the operator]</mark> : <>{value}</>;
}

export function LawyerNote() {
  return (
    <p className="todo">
      Note: this text is a draft and must be reviewed by a specialist lawyer before go-live.
    </p>
  );
}
