/**
 * Secondary ribbon tabs — public surface.
 *
 * Each tab lives in its own module under ./ribbon/; this file re-exports them
 * so the import surface of the ribbon stays stable.
 */
export { RibbonInsertTab, type RibbonInsertTabProps } from './ribbon/InsertTab';
export { RibbonLayoutTab, type RibbonLayoutTabProps } from './ribbon/LayoutTab';
export { RibbonReviewTab, type RibbonReviewTabProps } from './ribbon/ReviewTab';
export { RibbonViewTab, type RibbonViewTabProps } from './ribbon/ViewTab';
export { RibbonTableTab, type RibbonTableTabProps } from './ribbon/TableTab';
