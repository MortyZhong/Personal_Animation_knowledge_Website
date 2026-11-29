import { Map } from "lucide-react";

interface Props {
  storageUnavailable: boolean;
}

export function Footer({ storageUnavailable }: Props) {
  return (
    <footer>
      <span>
        <Map size={14} /> My Learning Map <i>·</i> Made of curiosity & a little
        bit of code.
      </span>
      <span>
        {storageUnavailable
          ? "Progress is kept for this session only"
          : "Your progress stays in this browser"}
        <span className="footer-flower">✿</span>
      </span>
    </footer>
  );
}
