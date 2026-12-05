import { Switch } from "@/components/ui/switch";
import { useTheme } from "@/lib/context/ThemeContext";

/** Settings > Appearance switch for seasonal touches, saved on this device. */
export function SeasonalToggle() {
  const { seasonalOn, setSeasonalOn } = useTheme();
  return (
    <label className="mt-4 flex items-center justify-between gap-3">
      <span>
        <span className="block text-sm font-medium text-foreground">Seasonal touches</span>
        <span className="block text-sm text-muted-foreground">Small festive extras, like a Santa hat in December.</span>
      </span>
      <Switch checked={seasonalOn} onCheckedChange={setSeasonalOn} aria-label="Seasonal touches" />
    </label>
  );
}
