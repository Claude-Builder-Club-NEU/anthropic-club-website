/**
 * Full-bleed city scenes for the homepage cards and the /nyc hero.
 *
 * An orange sky with a soft glow in the middle, over a skyline drawn as cream towers
 * with a wobbly, hand-drawn ink outline, in the style of the club's NYC Instagram posts. The
 * sun is the Claude spark, setting behind the towers, and a film grain sits
 * on the sky only.
 *
 *   nyc     Chrysler, Empire State, One World Trade, over the river
 *   boston  Custom House Tower, the Prudential, 200 Clarendon, and the Zakim
 *           bridge across the front
 *
 * Inline SVG (no image request). Drawn at 600 x 720 and cropped with `slice`
 * from the bottom, so it fills any card: the copy sits in the orange sky above
 * the towers and the buttons on the dark water. Decorative: hidden from assistive
 * tech.
 */

const W = 600;
const H = 720;
const G = 620; // ground / waterline
const INK = "#141413";
const CREAM = "#faf7f0";
const BACK = "#e7dccd";

const OUTLINE = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" };
const DETAIL = { stroke: INK, strokeWidth: 1.6, strokeLinecap: "round", fill: "none" };

const range = (from, to, step) => {
  const out = [];
  for (let v = from; v <= to + 0.001; v += step) out.push(v);
  return out;
};

const box = (x, w, h, lift = 0) => `M${x} ${G - lift}v${-h}h${w}v${h}z`;
const tier = (cx, w, h, lift = 0) => box(cx - w / 2, w, h, lift);

/* The official Claude spark (94 x 94), as in src/assets/brand. */
const SPARK =
  "M18.7657 62.4437L37.1822 52.1167L37.4857 51.2122L37.1822 50.7085H36.2715L33.1852 50.5208L22.6615 50.2391L13.5545 49.8636L4.70044 49.3942L2.47428 48.9248L0.399902 46.1553L0.602281 44.794L2.47428 43.5266L5.15579 43.7613L11.0754 44.1837L19.98 44.794L26.4055 45.1695L35.9679 46.1553H37.4857L37.6881 45.545L37.1822 45.1695L36.7774 44.794L27.5692 38.5508L17.6021 31.9791L12.3908 28.1769L9.60812 26.2524L8.19147 24.4686L7.58433 20.5256L10.1141 17.7091L13.5545 17.9438L14.4146 18.1785L17.9056 20.8542L25.343 26.6279L35.0572 33.7629L36.4739 34.9364L37.0443 34.5514L37.1316 34.2792L36.4739 33.1996L31.212 23.6706L25.596 13.9539L23.0663 9.91695L22.4086 7.52296C22.1538 6.51831 22.0038 5.68714 22.0038 4.65957L24.8877 0.716544L26.5067 0.200195L30.4025 0.716544L32.0215 2.12477L34.4501 7.66379L38.3458 16.3478L44.4172 28.1769L46.188 31.6975L47.1493 34.9364L47.5035 35.9222H48.1106V35.3589L48.6166 28.6933L49.5273 20.5256L50.438 10.0108L50.7415 7.05356L52.2088 3.48605L55.1433 1.56148L57.42 2.64112L59.292 5.31674L59.039 7.05356L57.926 14.2824L55.7504 25.5952L54.3337 33.1996H55.1433L56.1046 32.2138L59.9497 27.1442L66.3752 19.0704L69.2085 15.8784L72.5478 12.3579L74.6728 10.668H78.7203L81.6548 15.0804L80.3394 19.6337L76.1906 24.8911L72.7502 29.3504L67.8172 35.9595L64.7562 41.2734L65.0307 41.7118L65.7681 41.6489L76.8989 39.255L82.9197 38.1753L90.1041 36.9549L93.3422 38.457L93.6963 40.006L92.4315 43.151L84.7411 45.0287L75.7353 46.8594L62.3244 50.0164L62.1759 50.1358L62.3512 50.3958L68.399 50.9432L70.9794 51.084H77.3037L89.0922 51.9759L92.1785 53.9944L93.9999 56.4822L93.6963 58.4068L88.9404 60.8008L82.5655 59.2987L67.6401 55.7312L62.5301 54.4638H61.8217V54.8862L66.0717 59.064L73.9139 66.1051L83.6786 75.2116L84.1845 77.4648L82.9197 79.2485L81.6042 79.0608L73.0032 72.5829L69.6639 69.6726L62.1759 63.3356H61.67V63.9928L63.3902 66.5276L72.5478 80.2812L73.0032 84.5059L72.3454 85.8672L69.9675 86.7121L67.3871 86.2427L61.9735 78.6852L56.4587 70.2359L52.0064 62.6315L51.4687 62.971L48.8189 91.2654L47.6047 92.7206L44.7714 93.8002L42.3934 92.0164L41.1286 89.1061L42.3934 83.3324L43.9113 75.8219L45.1255 69.8604L46.2386 62.4437L46.9184 59.9661L46.8583 59.8003L46.3153 59.8916L40.7238 67.5603L32.2239 79.0608L25.4948 86.2427L23.8758 86.8999L21.0931 85.4447L21.3461 82.863L22.9145 80.5629L32.2239 68.7338L37.8399 61.3641L41.4594 57.1337L41.4242 56.5218L41.2244 56.5048L16.489 72.6299L12.0873 73.1932L10.1647 71.4094L10.4176 68.4991L11.3283 67.5603L18.7657 62.4437Z";

const Sun = ({ cx, cy, size }) => {
  const s = size / 94;
  return (
    <path
      d={SPARK}
      fill={CREAM}
      stroke={INK}
      strokeWidth={2.4 / s}
      strokeLinejoin="round"
      transform={`translate(${cx - 47 * s} ${cy - 47 * s}) scale(${s})`}
    />
  );
};

/* Plain blocks with vertical window lines. */
const Blocks = ({ items, fill = CREAM, step = 14 }) => (
  <>
    <path d={items.map(([x, w, h]) => box(x, w, h)).join("")} fill={fill} {...OUTLINE} />
    <path
      d={items
        .map(([x, w, h]) =>
          range(x + step, x + w - step / 2, step)
            .map((lx) => `M${lx} ${G - h + 10}V${G}`)
            .join(""),
        )
        .join("")}
      {...DETAIL}
    />
  </>
);

const NycTowers = () => (
  <>
    <Blocks
      fill={BACK}
      items={[
        [-6, 50, 120], [40, 42, 158], [214, 40, 140], [338, 40, 118],
        [374, 46, 150], [512, 46, 136], [552, 56, 104],
      ]}
    />

    {/* Chrysler. */}
    <path
      d={
        tier(150, 46, 196) +
        `M129 ${G - 196}v-9a21 21 0 0 1 42 0v9` +
        `M134 ${G - 205}v-8a16 16 0 0 1 32 0v8` +
        `M139 ${G - 213}v-7a11 11 0 0 1 22 0v7`
      }
      fill={CREAM}
      {...OUTLINE}
    />
    <path d={`M150 ${G - 231}V${G - 286}`} {...OUTLINE} fill="none" />
    <path
      d={range(137, 163, 8.7).map((x) => `M${x} ${G - 186}V${G}`).join("")}
      {...DETAIL}
    />
    <path
      d={[[134, 205], [139, 213], [144, 220]]
        .map(([x, h]) => `M${x + 4} ${G - h + 1}l3 -7 3 7`)
        .join("")}
      {...DETAIL}
    />

    {/* Empire State. */}
    <path
      d={
        tier(290, 96, 124) +
        tier(290, 70, 50, 124) +
        tier(290, 48, 30, 174) +
        tier(290, 30, 22, 204) +
        tier(290, 10, 28, 226)
      }
      fill={CREAM}
      {...OUTLINE}
    />
    <path d={`M290 ${G - 254}V${G - 292}`} {...OUTLINE} fill="none" />
    <path
      d={
        range(G - 100, G - 20, 26).map((y) => `M242 ${y}h96`).join("") +
        range(266, 314, 12).map((x) => `M${x} ${G - 168}V${G - 128}`).join("")
      }
      {...DETAIL}
    />

    {/* One World Trade. */}
    <path
      d={`M436 ${G}v-26l13 -210h26l13 210v26z`}
      fill={CREAM}
      {...OUTLINE}
    />
    <path d={`M462 ${G - 236}V${G - 300}`} {...OUTLINE} fill="none" />
    <path
      d={`M449 ${G - 236}L462 ${G - 26}L475 ${G - 236}M436 ${G - 26}h52`}
      {...DETAIL}
    />

    <Blocks
      items={[
        [-6, 72, 62], [194, 40, 54], [342, 58, 70], [494, 50, 48], [540, 70, 76],
      ]}
    />
  </>
);

const BostonTowers = () => (
  <>
    <Blocks
      fill={BACK}
      items={[
        [-6, 54, 112], [44, 38, 146], [150, 44, 128], [262, 34, 150],
        [384, 40, 120], [470, 46, 140], [560, 50, 116],
      ]}
    />

    {/* Custom House Tower. */}
    <path
      d={
        tier(110, 32, 150) +
        tier(110, 40, 12, 150) +
        `M90 ${G - 162}L110 ${G - 200}L130 ${G - 162}z`
      }
      fill={CREAM}
      {...OUTLINE}
    />
    <path d={`M110 ${G - 200}V${G - 218}`} {...OUTLINE} fill="none" />
    <circle cx="110" cy={G - 174} r="5" fill={CREAM} {...DETAIL} />
    <path d={range(100, 120, 5).map((x) => `M${x} ${G - 144}V${G}`).join("")} {...DETAIL} />

    {/* The Prudential. */}
    <path d={tier(222, 60, 214) + tier(222, 36, 14, 214)} fill={CREAM} {...OUTLINE} />
    <path d={`M214 ${G - 228}V${G - 272}M230 ${G - 228}V${G - 262}`} {...OUTLINE} fill="none" />
    <path d={range(G - 196, G - 16, 22).map((y) => `M192 ${y}h60`).join("")} {...DETAIL} />

    {/* 200 Clarendon, the Hancock: slanted slab with the notch. */}
    <path d={`M308 ${G}V${G - 222}l44 16V${G}z`} fill={CREAM} {...OUTLINE} />
    <path
      d={`M330 ${G - 214}V${G}` + range(G - 190, G - 20, 26).map((y) => `M308 ${y}l44 4`).join("")}
      {...DETAIL}
    />

    <Blocks items={[[-6, 60, 58], [140, 44, 66], [252, 40, 48], [600, 10, 10]]} />

    {/* Zakim bridge across the front: two pointed towers, fanned cables. */}
    <g>
      {[430, 540].map((x) => (
        <g key={x}>
          <path
            d={range(0, 5, 1)
              .map(
                (i) =>
                  `M${x} ${G - 150 + i * 10}L${x - 30 - i * 14} ${G - 38}` +
                  `M${x} ${G - 150 + i * 10}L${x + 30 + i * 14} ${G - 38}`,
              )
              .join("")}
            stroke={INK}
            strokeWidth="1.3"
            opacity="0.8"
          />
          <path
            d={`M${x - 20} ${G}L${x - 4} ${G - 160}L${x} ${G - 196}L${x + 4} ${G - 160}L${x + 20} ${G}h-8L${x} ${G - 110}L${x - 12} ${G}z`}
            fill={CREAM}
            {...OUTLINE}
          />
        </g>
      ))}
      <path d={`M360 ${G - 40}H${W + 10}v9H360z`} fill={CREAM} {...OUTLINE} />
    </g>
  </>
);

/* Shared defs: the sky glow, the hand-drawn wobble and the grain. */
const Defs = ({ id }) => (
  <defs>
    {/* An orange block: brightest in the middle, with a soft vignette
        toward the edges. */}
    <radialGradient id={`${id}-sky`} cx="0.5" cy="0.48" r="0.75">
      <stop offset="0" stopColor="#e9916a" />
      <stop offset="0.6" stopColor="#dc7e57" />
      <stop offset="1" stopColor="#c56a45" />
    </radialGradient>
    {/* Darkens the top of the sky, where the white copy sits. */}
    <linearGradient id={`${id}-top`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#7a2e12" stopOpacity="0.55" />
      <stop offset="0.58" stopColor="#7a2e12" stopOpacity="0" />
    </linearGradient>
    {/* Wobbles every line a little, so the towers read as drawn by hand
        rather than ruled. */}
    <filter id={`${id}-rough`} x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="4" xChannelSelector="R" yChannelSelector="G" />
    </filter>
    <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="3" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
    </filter>
  </defs>
);

/* The sky with grain on it, and nothing else: the towers stay clean. */
const Sky = ({ id, width, groundY }) => (
  <>
    <rect width={width} height={groundY} fill={`url(#${id}-sky)`} />
    <rect width={width} height={groundY} fill={`url(#${id}-top)`} />
    <rect
      width={width}
      height={groundY}
      filter={`url(#${id}-grain)`}
      opacity="0.14"
      style={{ mixBlendMode: "multiply" }}
    />
  </>
);

const CityScene = ({ city = "nyc", className }) => {
  const id = `scene-${city}`;
  const nyc = city === "nyc";
  return (
    <svg
      className={className}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <Defs id={id} />
      <Sky id={id} width={W} groundY={G} />

      <g filter={`url(#${id}-rough)`}>
        <Sun cx={nyc ? 378 : 486} cy={G - 200} size={nyc ? 120 : 112} />
        {nyc ? <NycTowers /> : <BostonTowers />}
      </g>

      <rect y={G} width={W} height={H - G} fill={INK} />
    </svg>
  );
};

export default CityScene;
