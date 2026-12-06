type WordmarkProps = {
  href?: string;
  inverse?: boolean;
  first?: string;
  second?: string;
  tagline?: string;
  label?: string;
  className?: string;
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
};

export default function Wordmark({
  href = "/",
  inverse = false,
  first = "COFFEE",
  second = "LOCA",
  tagline = "GOOD COFFEE, GOOD COMPANY",
  label = "Coffee Loca, kembali ke beranda",
  className = "",
  onClick,
}: WordmarkProps) {
  const cls = `wordmark${inverse ? " wordmark-inverse" : ""}${className ? ` ${className}` : ""}`;
  // Default brand: the full COFFEE LOCA logo (light + dark variant, CSS picks one per background)
  if (first === "COFFEE" && second === "LOCA") {
    return (
      <a className={`${cls} wordmark-full`} href={href} aria-label={label} onClick={onClick}>
        <img className="wordmark-full-img wordmark-full-light" src="/loca-logo.webp" alt="" width={640} height={119} />
        <img className="wordmark-full-img wordmark-full-dark" src="/loca-logo-dark.webp" alt="" width={640} height={119} />
      </a>
    );
  }
  return (
    <a className={cls} href={href} aria-label={label} onClick={onClick}>
      <img className="wordmark-logo" src="/white-coffee-bean.png" alt="" />
      <span className="wordmark-type"><span>{first} <b>{second}</b><em aria-hidden="true">/</em></span><small>{tagline}</small></span>
    </a>
  );
}
