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

/** Barn nisse in a green and yellow farm coverall, with wellies and a fork. */
export function BarnNisse({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 150" className={className} aria-hidden="true">
      {/* Pitchfork */}
      <path d="M12 34v112" stroke="#a8713a" strokeWidth="5" />
      <path
        d="M3 8v16q0 10 9 10t9-10V8M12 6v28"
        stroke="#c9ced6"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />
      {/* Wellies */}
      <path
        d="M33 122h17v24H24q0-9 9-10zM51 122h17v14q9 1 9 10H51z"
        fill="#14532d"
      />
      <path d="M33 122h17v5H33zM51 122h17v5H51z" fill="#ffd400" />
      {/* Arms */}
      <path
        d="M28 86Q18 92 13 76M73 86q15 8 10 26"
        stroke="#0a7a3b"
        strokeWidth="13"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="12" cy="72" r="8" fill="#f6c59c" />
      <circle cx="83" cy="116" r="8" fill="#f6c59c" />
      {/* Coverall */}
      <path d="M24 124q-5-48 26-48t26 48z" fill="#0a7a3b" />
      <path d="M25 106h50l1 8H24z" fill="#ffd400" />
      <path d="M50 84v40" stroke="#ffd400" strokeWidth="2.5" />
      <path d="M58 94h11v9H58z" fill="#ffd400" />
      {/* Face, beard and a straw */}
      <circle cx="50" cy="56" r="22" fill="#f6c59c" />
      <path
        d="M27 58q3 40 23 44 20-4 23-44-8 10-23 10t-23-10z"
        fill="#e8e2d2"
      />
      <path
        d="M50 66q-14-6-18 4 10 5 18 1 8 4 18-1-4-10-18-4z"
        fill="#cfc7b2"
      />
      <circle cx="41" cy="54" r="3" fill="#151525" />
      <circle cx="59" cy="54" r="3" fill="#151525" />
      <circle cx="50" cy="63" r="6" fill="#ef6a5a" />
      <path d="M56 74l22-7" stroke="#ffd400" strokeWidth="2.5" />
      {/* Hat */}
      <path d="M26 46Q34 6 72 4q-8 8-3 16 6 12 5 26z" fill="#e0142f" />
      <circle cx="74" cy="6" r="7" fill="#fff" />
      <rect x="22" y="40" width="56" height="10" rx="5" fill="#ffd400" />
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
      <g className="xmas-blink-a">
        <circle cx="60" cy="38" r="5" fill="#ffe14a" />
        <circle cx="46" cy="72" r="5" fill="#ff3b3b" />
        <circle cx="78" cy="104" r="6" fill="#35e0ff" />
        <circle cx="30" cy="110" r="5" fill="#ffe14a" />
      </g>
      <g className="xmas-blink-b">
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

/** Reindeer pulling a lowered sleigh, with a VAR bus in tow. */
export function SleighAndVarBus({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 560 130" className={className} aria-hidden="true">
      <ellipse cx="292" cy="122" rx="86" ry="7" fill="#39ff88" opacity=".6" />
      {/* VAR bus */}
      <path
        d="M10 30q0-12 12-12h148q14 0 18 14l10 40v34H10z"
        fill="#fff6e0"
        stroke="#c4122f"
        strokeWidth="4"
      />
      <path d="M12 80h184v12H12z" fill="#12813f" />
      <path d="M150 30h18q6 0 8 8l6 26h-32z" fill="#5fd4ff" />
      <rect x="24" y="28" width="112" height="44" rx="5" fill="#111" />
      <text
        x="80"
        y="62"
        fontSize="34"
        fontWeight="900"
        textAnchor="middle"
        fill="#39ff88"
      >
        VAR
      </text>
      <rect x="66" y="93" width="64" height="15" rx="2" fill="#fff" />
      <text
        x="98"
        y="105"
        fontSize="13"
        fontWeight="900"
        textAnchor="middle"
        fill="#111"
      >
        N1SSE
      </text>
      <g className="xmas-blink-a">
        <circle cx="34" cy="16" r="6" fill="#ff3b3b" />
        <circle cx="94" cy="14" r="6" fill="#ffe14a" />
        <circle cx="154" cy="16" r="6" fill="#39ff88" />
      </g>
      <g className="xmas-blink-b">
        <circle cx="64" cy="15" r="6" fill="#35e0ff" />
        <circle cx="124" cy="15" r="6" fill="#ff4fc3" />
      </g>
      {[44, 160].map((x) => (
        <g key={x}>
          <circle cx={x} cy="108" r="16" fill="#111" />
          <circle cx={x} cy="108" r="9" fill="#ffcf3f" />
        </g>
      ))}
      {/* Tow rope, sack and driver */}
      <path d="M198 102h28" stroke="#ffcf3f" strokeWidth="4" />
      <path d="M226 72q-8-46 22-42 30 2 24 44z" fill="#8a5a2b" />
      <path
        d="M236 34q10 6 24 0"
        stroke="#ffcf3f"
        strokeWidth="4"
        fill="none"
      />
      <path d="M284 78q-2-30 20-30t22 30z" fill="#e0142f" />
      <path d="M318 62l22 2" stroke="#e0142f" strokeWidth="10" />
      <circle cx="306" cy="36" r="14" fill="#f6c59c" />
      <path d="M292 38q2 26 16 28 12-4 13-26-8 8-29-2z" fill="#fffdf5" />
      <path d="M294 31h28v7h-28z" fill="#151525" />
      <path d="M291 28q2-24-24-24 22-8 36 0 12 8 18 24z" fill="#12813f" />
      <rect x="289" y="24" width="34" height="7" rx="3.5" fill="#fff" />
      <circle cx="266" cy="6" r="6" fill="#fff" />
      {/* Sleigh, lowered, with racing stripes */}
      <path
        d="M218 56q8 18 30 18h78q18 0 24-18l12 4q-4 44-36 44h-74q-34 0-34-48z"
        fill="#d3122e"
      />
      <path d="M224 80h134M228 88h124" stroke="#ffcf3f" strokeWidth="4" />
      <path
        d="M224 118h128q22 0 20-20M250 104v14M322 104v14"
        stroke="#ffcf3f"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      {/* Reins */}
      <path
        d="M340 64q60 20 124-6M362 92h54"
        stroke="#ff4fc3"
        strokeWidth="3"
        fill="none"
      />
      {/* Reindeer in full gallop, with shades */}
      <path
        d="M424 88l-18 30M434 90l4 30M484 90l-6 30M494 86l20 28"
        stroke="#8a5a2b"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M410 62l-12-8 4 16z" fill="#e3bd8b" />
      <ellipse cx="454" cy="76" rx="48" ry="21" fill="#a56c35" />
      <path d="M440 55h22v42h-22z" fill="#e0142f" />
      <path d="M484 74l14-40 22 8-14 42z" fill="#a56c35" />
      <ellipse cx="520" cy="42" rx="24" ry="13" fill="#a56c35" />
      <circle cx="543" cy="42" r="7" fill="#ff2b2b" />
      <path d="M508 32h28l-3 9h-22z" fill="#151525" />
      <path
        d="M504 30Q494 18 500 4M499 18l-12-8M512 28q0-14 12-24M516 15l-8-10"
        stroke="#d9a35c"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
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
