import { useEffect } from "react";
import DesignLabApp from "./designlab/DesignLabApp";
import "./designlab/designlab.css";

const FONT_LINK_ID = "uc-designlab-fonts";
const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=Anton&family=Bree+Serif&family=Graduate&family=Lobster&family=Oswald:wght@700&family=Poppins:wght@400;500;600;700&display=swap";

/**
 * /designlab — the new standalone UniformConnect Design Lab, kept separate from
 * the older /design-lab page for review. All lab styles are scoped to .uc-designlab.
 */
const DesignLabStandalone = () => {
  useEffect(() => {
    const previous = document.title;
    document.title = "Design Lab | UniformConnect";

    // Fonts used by the lab's text, name and number styles.
    let fontLink = document.getElementById(FONT_LINK_ID) as HTMLLinkElement | null;
    if (!fontLink) {
      fontLink = document.createElement("link");
      fontLink.id = FONT_LINK_ID;
      fontLink.rel = "stylesheet";
      fontLink.href = FONT_HREF;
      document.head.appendChild(fontLink);
    }

    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="uc-designlab">
      <DesignLabApp />
    </div>
  );
};

export default DesignLabStandalone;
