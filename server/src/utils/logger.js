const stamp = (level) => `[${new Date().toISOString()}] ${level.toUpperCase().padEnd(5)}`;

export const logger = {
  info: (...args) => console.log(stamp('info'), ...args),
  warn: (...args) => console.warn(stamp('warn'), ...args),
  error: (...args) => console.error(stamp('error'), ...args),
  debug: (...args) => {
    if (process.env.NODE_ENV !== 'production') console.log(stamp('debug'), ...args);
  },
};
