/** The sun and the moon in one drawing, so that one becomes the other (reveal.css). It shows the theme a press would give. */
export const Orb = () => (
  <svg className="orb" viewBox="0 0 20 20" aria-hidden="true">
    <mask id="orb-bite">
      <rect width="20" height="20" fill="#fff" />
      <circle className="bite" cx="14.2" cy="5.8" r="6.2" fill="#000" stroke="none" />
    </mask>
    <g className="disc">
      <circle cx="10" cy="10" r="7.4" mask="url(#orb-bite)" />
    </g>
    <path className="rays" d="M10 1.6v1.6M10 16.8v1.6M1.6 10h1.6M16.8 10h1.6M4.06 4.06l1.13 1.13M14.81 14.81l1.13 1.13M15.94 4.06l-1.13 1.13M5.19 14.81l-1.13 1.13" />
  </svg>
);
