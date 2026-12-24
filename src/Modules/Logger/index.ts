// The console + daily-file logger every module uses: @showtrak/protocol/runtime's,
// shared with ShowTrak Server, so the two apps log identically. Leveled lines
// with coloured console tags, and a plain copy batched asynchronously into
// ShowTrakTimers-YYYY-MM-DD.log in the app's logs folder (rolling over at
// midnight). LOG_LEVEL, LOG_TO_CONSOLE and LOG_TO_FILE are read when this loads.
import { CreateAppLogging, IsSquirrelStartupRun } from '@showtrak/protocol/runtime';
import { Manager as AppDataManager } from '../AppData';

export const { CreateLogger, configure, flushLogWrites } = CreateAppLogging({
  AppName: 'ShowTrakTimers',
  LogDirectory: AppDataManager.GetLogsDirectory(),
  // A Squirrel install, update or uninstall run on Windows leaves no log file.
  SkipFileWrites: IsSquirrelStartupRun(),
});
