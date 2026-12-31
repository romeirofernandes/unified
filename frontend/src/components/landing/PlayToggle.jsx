import { PauseIcon, PlayIcon } from "@hugeicons/core-free-icons";
import IconButton from "@/components/shared/IconButton";

export default function PlayToggle({ playing, onToggle }) {
  return <IconButton icon={playing ? PauseIcon : PlayIcon} label={playing ? "Pause animation" : "Play animation"} tooltip={playing ? "Pause" : "Play"} onClick={onToggle} />;
}
