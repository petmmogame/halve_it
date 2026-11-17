/** The wordmark, itself sliced in two along a diagonal; the halves part on load. */
export const Logo = ({ size = 'large' }: { size?: 'large' | 'small' }) => (
  <h1 className={`logo logo-${size}`} aria-label="Halve It">
    <span className="logo-half logo-top" aria-hidden="true">
      Halve It
    </span>
    <span className="logo-half logo-bottom" aria-hidden="true">
      Halve It
    </span>
    <span className="logo-blade" aria-hidden="true" />
  </h1>
);
