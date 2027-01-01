import { useId } from "react";

// A question and its answer.
export default function BrandMark({ className = "size-7" }) {
  const id = useId();
  return (
    <svg className={className} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="14" y1="0" x2="14" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ff7d42" />
          <stop offset="1" stopColor="#d2440c" />
        </linearGradient>
      </defs>
      <rect width="28" height="28" rx="8" fill={`url(#${id})`} />
      <rect x=".5" y=".5" width="27" height="27" rx="7.5" stroke="#b93a08" />
      <rect x="1.5" y="1.5" width="25" height="25" rx="6.5" stroke="#fff" strokeOpacity=".24" />
      <rect x="6.2" y="7.4" width="10.6" height="5.4" rx="2.7" fill="#fff" fillOpacity=".64" />
      <rect x="11.2" y="15.2" width="10.6" height="5.4" rx="2.7" fill="#fff" />
    </svg>
  );
}
