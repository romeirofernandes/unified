import * as React from "react";

/**
 * For a page with many figures: inside `<Resting value>` a figure plays on to its
 * finished moment and sleeps there, until the value is false or it is pressed.
 * It has its own file so a page can use it without loading the whole kit.
 */
export const Resting = React.createContext(false);
