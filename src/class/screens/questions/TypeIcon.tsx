/** What kind of question it is, as a picture: in the list of kinds to add, on each question's card and in its editor. */
import {
  ArrowRightLeft,
  ChartLine,
  CircleCheckBig,
  Equal,
  ListOrdered,
  PenLine,
  Table2,
  Triangle,
  type LucideIcon,
} from "lucide-react";
import type { QuestionType } from "../../../../shared/questions";
import { ICON } from "../../../ui/base/styles";

const ICONS: Record<QuestionType, LucideIcon> = {
  number: Equal,
  choice: CircleCheckBig,
  graph: ChartLine,
  steps: ListOrdered,
  table: Table2,
  match: ArrowRightLeft,
  geometry: Triangle,
  open: PenLine,
};

/** `tile`: on a tinted square, at the start of a card. */
export function TypeIcon({ type, tile = false }: { type: QuestionType; tile?: boolean }) {
  const Icon = ICONS[type];
  const icon = <Icon size={20} aria-hidden="true" className="shrink-0" />;
  return tile ? (
    <span aria-hidden="true" className={`${ICON} size-10 rounded-(--mc-radius) bg-selected text-accent`}>
      {icon}
    </span>
  ) : (
    icon
  );
}
