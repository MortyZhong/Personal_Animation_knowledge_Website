import {
  Brain,
  Cloud,
  Code2,
  Cpu,
  Database,
  Network,
  Box,
  FileCode2,
  Globe2,
  Server,
  Zap,
  BookOpen,
  MonitorSmartphone,
  Palette,
  Languages,
} from "lucide-react";
const icons = {
  brain: Brain,
  cloud: Cloud,
  code: Code2,
  cpu: Cpu,
  database: Database,
  network: Network,
  box: Box,
  file: FileCode2,
  globe: Globe2,
  server: Server,
  zap: Zap,
  book: BookOpen,
  frontend: MonitorSmartphone,
  palette: Palette,
  languages: Languages,
};
export function Icon({
  name = "book",
  size = 22,
}: {
  name?: string;
  size?: number;
}) {
  const Component = icons[name as keyof typeof icons] ?? BookOpen;
  return <Component size={size} strokeWidth={1.7} aria-hidden="true" />;
}
