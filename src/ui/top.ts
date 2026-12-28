/** Back to the top of the character screen, also when it is one of several views that scroll by themselves. */
export const toTop = (view = 'sheet') => { scrollTo(0, 0); document.querySelector(`.views > [data-view=${view}]`)?.scrollTo(0, 0) }
