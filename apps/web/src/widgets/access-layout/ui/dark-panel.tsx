import { Geist } from "next/font/google"

import artwork from "./dark-panel.svg"

// Loaded only where the panel is shown
const geist = Geist({ subsets: ["latin"], weight: "600", preload: false })

// Decoration: what the product does, with an example of an invoice. Drawn for 684 x 920
// and scaled as one picture. The artwork is a background, because a browser does not
// load the background of something hidden, such as this panel on a phone
export const DarkPanel = () => (
  <div
    aria-hidden
    data-testid="dark-panel"
    className="h-full overflow-hidden rounded-[19px] bg-panel"
  >
    <svg
      viewBox="0 0 684 920"
      preserveAspectRatio="xMidYMin meet"
      className="size-full bg-contain bg-top bg-no-repeat"
      style={{ backgroundImage: `url(${artwork.src})` }}
    >
      {/* The style "Display", in the units of the picture and not in pixels of the page.
          The design says -2.16, but the browser's Geist is a little narrower: with this
          the lines end where they end in the design */}
      <g
        className={geist.className}
        style={{
          fontSize: 48,
          fontWeight: 600,
          letterSpacing: -2.095,
        }}
      >
        <text x="54" y="206.5" className="fill-white">
          See what changed.
        </text>
        <text x="54" y="262.5" className="fill-highlight">
          Check it at the source.
        </text>
      </g>
    </svg>
  </div>
)
