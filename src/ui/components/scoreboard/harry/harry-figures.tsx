type NisseProps = {
  hat?: string;
  jacket?: string;
  className?: string;
};

/** Nisse with a mullet, speed shades, gold chain, tennis socks and clogs. */
export function Nisse({
  hat = "#e0142f",
  jacket = "#12813f",
  className,
}: NisseProps) {
  return (
    <svg viewBox="0 0 100 150" className={className} aria-hidden="true">
      {/* Mullet */}
      <path d="M27 52h46l6 34q-29 12-58 0z" fill="#8a5a2b" />
      {/* Legs, tennis socks, clogs */}
      <path d="M36 112h12v22H36zM52 112h12v22H52z" fill="#2f5fa8" />
      <path d="M36 126h12v12H36zM52 126h12v12H52z" fill="#fff" />
      <path
        d="M36 129h12M52 129h12M36 133h12M52 133h12"
        stroke="#e0142f"
        strokeWidth="1.5"
      />
      <path
        d="M26 146q0-10 12-10h11v10zM74 146q0-10-12-10H51v10z"
        fill="#ff7a1a"
      />
      {/* Arms, one waving */}
      <path
        d="M27 88Q8 82 12 58"
        stroke={jacket}
        strokeWidth="13"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M73 88q16 6 11 24"
        stroke={jacket}
        strokeWidth="13"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="12" cy="52" r="8" fill="#f6c59c" />
      <circle cx="84" cy="116" r="8" fill="#f6c59c" />
      {/* Track suit over a well-fed belly */}
      <path d="M24 118q-4-42 26-42t26 42z" fill={jacket} />
      <path
        d="M31 116q-3-28 9-37M69 116q3-28-9-37"
        stroke="#fff"
        strokeWidth="3"
        fill="none"
      />
      {/* Face, beard, moustache, nose */}
      <circle cx="50" cy="56" r="22" fill="#f6c59c" />
      <path
        d="M27 58q3 40 23 44 20-4 23-44-8 10-23 10t-23-10z"
        fill="#fffdf5"
      />
      <path
        d="M50 66q-14-6-18 4 10 5 18 1 8 4 18-1-4-10-18-4z"
        fill="#efe9da"
      />
      <circle cx="50" cy="63" r="5.5" fill="#ef6a5a" />
      <path
        d="M38 88q12 14 24 0"
        stroke="#ffcf3f"
        strokeWidth="4"
        strokeDasharray="4 1.5"
        fill="none"
      />
      <circle cx="50" cy="97" r="5" fill="#ffcf3f" />
      {/* Speed shades */}
      <path d="M27 48h46l-3 10q-9 5-17-2h-6q-8 7-17 2z" fill="#151525" />
      <path d="M32 50h12l-6 6zM56 50h12l-6 6z" fill="#35e0ff" />
      {/* Hat */}
      <path d="M26 46Q34 6 72 4q-8 8-3 16 6 12 5 26z" fill={hat} />
      <circle cx="74" cy="6" r="7" fill="#fff" />
      <rect x="22" y="40" width="56" height="10" rx="5" fill="#fff" />
    </svg>
  );
}

export function Football({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="18.5" fill="#fff" stroke="#111" />
      <path
        d="M20 12l8 6-3 9H15l-3-9zM17 2h6l-3 5zM2 17l5 4-3 6zM38 17l-5 4 3 6zM9 34l3-6 6 6zM31 34l-3-6-6 6z"
        fill="#111"
      />
    </svg>
  );
}

/** Plastic tree with everything on it and a football for a star. */
export function TackyTree({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 150" className={className} aria-hidden="true">
      <path d="M52 126h16v12H52z" fill="#6b4324" />
      <path d="M40 134h40l-5 16H45z" fill="#e0142f" />
      <path
        d="M60 18l26 36H72l24 34H80l30 40H10l30-40H24l24-34H34z"
        fill="#0f9447"
      />
      <path
        d="M42 48q18 12 38-2M32 82q28 16 56-4M20 120q40 14 80-6"
        stroke="#ff4fc3"
        strokeWidth="6"
        strokeDasharray="3 2"
        fill="none"
      />
      <g className="harry-blink-a">
        <circle cx="60" cy="38" r="5" fill="#ffe14a" />
        <circle cx="46" cy="72" r="5" fill="#ff3b3b" />
        <circle cx="78" cy="104" r="6" fill="#35e0ff" />
        <circle cx="30" cy="110" r="5" fill="#ffe14a" />
      </g>
      <g className="harry-blink-b">
        <circle cx="72" cy="66" r="5" fill="#35e0ff" />
        <circle cx="54" cy="102" r="6" fill="#ff3b3b" />
        <circle cx="94" cy="120" r="5" fill="#ffe14a" />
        <circle cx="62" cy="58" r="4" fill="#ff3b3b" />
      </g>
      <circle cx="60" cy="13" r="12" fill="#ffcf3f" />
      <circle cx="60" cy="13" r="8.5" fill="#fff" stroke="#111" />
      <path d="M60 8.5l4 3-1.5 4.5h-5L56 11.5z" fill="#111" />
    </svg>
  );
}

/** Lowered estate car with a tree on the roof, towing a decorated caravan. */
export function LoweredEstate({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 540 130" className={className} aria-hidden="true">
      <ellipse cx="385" cy="121" rx="150" ry="8" fill="#39ff88" opacity=".6" />
      {/* Caravan */}
      <path
        d="M14 34q2-14 18-14h138q14 0 18 14l12 70H14z"
        fill="#fff6e0"
        stroke="#c4122f"
        strokeWidth="4"
      />
      <path d="M12 74h184l3 13H12z" fill="#12813f" />
      <rect x="32" y="36" width="52" height="28" rx="6" fill="#5fd4ff" />
      <rect x="112" y="34" width="34" height="68" rx="4" fill="#c4122f" />
      <circle cx="139" cy="70" r="3" fill="#ffcf3f" />
      <text
        x="58"
        y="98"
        fontSize="13"
        fontWeight="900"
        textAnchor="middle"
        fill="#c4122f"
      >
        HO HO HO
      </text>
      <path d="M198 100h42v6h-42z" fill="#333" />
      <g className="harry-blink-a">
        <circle cx="30" cy="20" r="5" fill="#ff3b3b" />
        <circle cx="86" cy="18" r="5" fill="#ffe14a" />
        <circle cx="142" cy="18" r="5" fill="#39ff88" />
      </g>
      <g className="harry-blink-b">
        <circle cx="58" cy="19" r="5" fill="#35e0ff" />
        <circle cx="114" cy="18" r="5" fill="#ff4fc3" />
        <circle cx="170" cy="20" r="5" fill="#ffe14a" />
      </g>
      {/* Tree strapped to the roof */}
      <path
        d="M268 38l-18-14 26 4-8-16 26 12 6-14 18 14 20-10 8 14 30-2-14 12z"
        fill="#0f9447"
      />
      {/* Boxy body */}
      <path
        d="M236 108V60l18-24h136l38 28 82 8q14 2 14 14v22z"
        fill="#d3122e"
      />
      <path d="M236 86h288v7H236z" fill="#ffcf3f" />
      <path
        d="M252 62l12-18h44v18zM316 62V44h40v18zM364 62V44h22l26 18z"
        fill="#aeeaff"
      />
      {/* Driver */}
      <path d="M366 46q6-14 20-12l-6 12z" fill="#e0142f" />
      <circle cx="376" cy="54" r="8" fill="#f6c59c" />
      <path d="M368 50h18v5h-18z" fill="#151525" />
      <path d="M368 58h16l-8 6z" fill="#fffdf5" />
      {/* Antlers on the door, red nose on the grille */}
      <path
        d="M330 44v-16m0 8l-8-6m8 2l8-6"
        stroke="#8a5a2b"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="527" cy="84" r="8" fill="#ff3b3b" />
      {/* Bonnet lamps, spoiler, exhaust */}
      <circle
        cx="488"
        cy="66"
        r="7"
        fill="#fff7b0"
        stroke="#111"
        strokeWidth="2"
      />
      <circle
        cx="470"
        cy="65"
        r="7"
        fill="#fff7b0"
        stroke="#111"
        strokeWidth="2"
      />
      <path d="M432 104h102v9H432zM228 104h204v7H228z" fill="#1b1b1b" />
      <rect x="292" y="93" width="70" height="14" rx="2" fill="#fff" />
      <text
        x="327"
        y="104"
        fontSize="11"
        fontWeight="900"
        textAnchor="middle"
        fill="#111"
      >
        HARRY 1
      </text>
      {/* Wheels with gold rims */}
      {[112, 274, 468].map((x) => (
        <g key={x}>
          <circle cx={x} cy="107" r="17" fill="#111" />
          <circle cx={x} cy="107" r="10" fill="#ffcf3f" />
          <path
            d={`M${x - 9} 107h18M${x} 98v18`}
            stroke="#8a6400"
            strokeWidth="2.5"
          />
        </g>
      ))}
    </svg>
  );
}

/** Reindeer on VAR duty: shades, whistle and a red fog light for a nose. */
export function VarReindeer({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 130 150" className={className} aria-hidden="true">
      <path
        d="M38 40Q18 34 20 8M28 28Q14 28 8 18M66 40Q86 34 84 8M76 28q14 0 20-10"
        stroke="#d9a35c"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      {/* Legs and hooves */}
      <path d="M36 112h11v28H36zM57 112h11v28H57z" fill="#8a5a2b" />
      <path d="M33 138h15v10H33zM56 138h15v10H56z" fill="#1b1b1b" />
      {/* Body in a hi-vis referee shirt */}
      <path d="M26 122q-6-46 26-46t26 46z" fill="#fff200" />
      <path d="M30 98q22 8 44 0v9q-22 8-45 0z" fill="#c9ced6" />
      <path
        d="M30 90Q14 104 26 114"
        stroke="#8a5a2b"
        strokeWidth="10"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M74 90q14 4 20-10"
        stroke="#8a5a2b"
        strokeWidth="10"
        strokeLinecap="round"
        fill="none"
      />
      {/* Head */}
      <path
        d="M30 44l-18-4q4 14 20 14zM74 44l18-4q-4 14-20 14z"
        fill="#8a5a2b"
      />
      <ellipse cx="52" cy="54" rx="23" ry="27" fill="#a56c35" />
      <ellipse cx="52" cy="68" rx="17" ry="14" fill="#e3bd8b" />
      <circle cx="52" cy="63" r="8" fill="#ff2b2b" />
      <circle cx="49" cy="60" r="2.5" fill="#fff" />
      <path
        d="M42 74q10 8 20 0"
        stroke="#5a3514"
        strokeWidth="2.5"
        fill="none"
      />
      <path d="M28 42h48l-3 11q-10 4-17-3h-8q-7 7-17 3z" fill="#151525" />
      <path d="M33 45h12l-6 6zM59 45h12l-6 6z" fill="#ff4fc3" />
      {/* VAR sign */}
      <path d="M94 70h5v40h-5z" fill="#777" />
      <rect
        x="70"
        y="50"
        width="56"
        height="30"
        rx="4"
        fill="#111"
        stroke="#ffcf3f"
        strokeWidth="3"
      />
      <text
        x="98"
        y="73"
        fontSize="22"
        fontWeight="900"
        textAnchor="middle"
        fill="#39ff88"
      >
        VAR
      </text>
    </svg>
  );
}
