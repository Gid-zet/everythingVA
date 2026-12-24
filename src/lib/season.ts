/** The Christmas look runs from December 1 to January 6, on the visitor's own clock. */
export function isChristmasSeason(date: Date): boolean {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
}

/** Set to "off" in localStorage by someone who turned the Christmas look off. */
export const FESTIVE_KEY = "festive";
/** The class on <html> that every festive style hangs from (see "Christmas look" in globals.css). */
export const FESTIVE_CLASS = "xmas";

/** Runs before the first paint, so the page never flashes from one look to the other. */
export const FESTIVE_SCRIPT = `(function(){try{var d=new Date(),m=d.getMonth();if((m===11||(m===0&&d.getDate()<=6))&&localStorage.getItem("${FESTIVE_KEY}")!=="off")document.documentElement.classList.add("${FESTIVE_CLASS}")}catch(e){}})()`;
