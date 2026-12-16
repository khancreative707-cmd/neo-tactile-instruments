import {
  LinearRulerPicker,
  type LinearRulerPickerProps,
} from "./components/LinearRulerPicker";

export type TactileRulerPickerProps = LinearRulerPickerProps;
export const TactileRulerPicker = LinearRulerPicker;

export function TactileRulerPickerShowcase() {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-[var(--bg-canvas)] px-6 select-none">
      <LinearRulerPicker min={1} max={50} defaultValue={1} />
    </main>
  );
}

export default TactileRulerPicker;
