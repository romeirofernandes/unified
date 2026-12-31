import { motion as Motion, useReducedMotion } from "motion/react";

// One quiet entrance, the first time something scrolls into view.
export default function Reveal({ children, delay = 0, className }) {
  const reduce = useReducedMotion();
  return (
    <Motion.div
      className={className}
      initial={{ opacity: 0, transform: reduce ? "none" : "translateY(14px)", filter: reduce ? "none" : "blur(4px)" }}
      whileInView={{ opacity: 1, transform: reduce ? "none" : "translateY(0px)", filter: reduce ? "none" : "blur(0px)" }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 0.5, delay, ease: [0.23, 1, 0.32, 1] }}
    >
      {children}
    </Motion.div>
  );
}
