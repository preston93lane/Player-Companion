type Nav = Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & Partial<Pick<Navigator, 'canShare' | 'share'>>
/**
 * iPhones and iPads get the share sheet, which has both Print and Save to Files. A plain download there can open the PDF over
 * the app with no way back, above all when the app was started from the home screen. iPads call themselves Macs, so touch tells them apart.
 */
export const sharesFiles = (file: File, nav: Nav = navigator) => (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)) && !!nav.share && !!nav.canShare?.({ files: [file] })
