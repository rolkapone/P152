import { AlertSettingsSchema, type AlertSettings, type SetupV1 } from "../schema/setupV1";
import { err, ok, type Result } from "../result";

export function setAlertSettings(
  setup: SetupV1,
  settings: AlertSettings,
  now: string,
): Result<SetupV1, "invalid"> {
  const parsed = AlertSettingsSchema.safeParse(settings);
  if (!parsed.success) return err("invalid");
  const current = setup.alertSettings;
  if (
    current.occupancyMax === settings.occupancyMax &&
    current.depthMarginMm === settings.depthMarginMm &&
    current.keyboardClearanceMm === settings.keyboardClearanceMm
  )
    return ok(setup);
  return ok({ ...setup, alertSettings: parsed.data, updatedAt: now });
}
