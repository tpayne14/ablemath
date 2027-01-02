import type { WorkspaceActions } from "../../doc/actions";
import type { Equation } from "../../doc/types";
import { Plus } from "lucide-react";
import { Button } from "../base";
import { MathField } from "../math/MathField";
import { SolveSection } from "./SolveSection";

export function EquationEditor({
  equation,
  actions,
  registerFirstField,
  onSolve,
}: {
  equation: Equation;
  actions: WorkspaceActions;
  registerFirstField(el: HTMLElement | null): void;
  /** Opens it to solve step by step. */
  onSolve?(): void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <MathField
        label="Equation"
        labelHidden
        value={equation.latex}
        onCommit={(latex) => actions.setLatex(equation.id, latex)}
        hint="Type math, like x^2 or sqrt, or use the math keyboard. Enter or leaving the box applies it."
        fieldRef={registerFirstField}
      />
      <SolveSection
        id={equation.id}
        latex={equation.latex}
        solving={equation.solving}
        actions={actions}
        onSolve={onSolve}
      />
      <div>
        {/* The same object becomes a System of Equations: its two functions under a brace. */}
        <Button
          variant="quiet"
          className="-ms-3 px-3"
          icon={<Plus size={18} />}
          onClick={() => actions.makeSystem(equation.id, [equation.latex, ""])}
          data-make-system=""
        >
          Add a second equation
        </Button>
      </div>
    </div>
  );
}
