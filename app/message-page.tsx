import { Logo } from "@/components/logo";
import styles from "./message-page.module.css";

/** A whole page with the logo, one title and one short explanation. */
export function MessagePage({
  title,
  text,
  link,
  children,
}: {
  title: string;
  text: string;
  link?: { href: string; label: string };
  children?: React.ReactNode;
}) {
  return (
    <main className={styles.page}>
      <Logo height={40} />
      <div className={styles.text}>
        <h1 className="page-title">{title}</h1>
        <p className="hf-lead">{text}</p>
        {children}
        {link && (
          <p>
            {/* A full page load, so a broken page always recovers. */}
            <a className={styles.link} href={link.href}>
              {link.label}
            </a>
          </p>
        )}
      </div>
    </main>
  );
}
