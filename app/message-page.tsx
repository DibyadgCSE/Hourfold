import styles from "./message-page.module.css";

/** A whole page with the logo, one title and one short explanation. */
export function MessagePage({
  title,
  text,
  link,
}: {
  title: string;
  text: string;
  link?: { href: string; label: string };
}) {
  return (
    <main className={styles.page}>
      {/* An SVG needs no resizing, so next/image adds nothing here. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.logo}
        src="/brand/logo.svg"
        alt="Hourfold"
        width={194}
        height={40}
      />
      <div className={styles.text}>
        <h1 className="page-title">{title}</h1>
        <p className={styles.lead}>{text}</p>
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
