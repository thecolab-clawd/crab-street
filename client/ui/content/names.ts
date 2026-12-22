// Names and colours for humans. Online names come from two reels, so nobody has to moderate a text box.
export const NAME_A = ['Wet', 'Honest', 'Sideways', 'Large', 'Left', 'Uncle', 'Quiet', 'Flat', 'Second', 'Cold', 'Reckless', 'Salty', 'Budget', 'Certified', 'Early', 'Loose', 'Sunday', 'Tidy', 'Windy', 'Golden'];
export const NAME_B = ['Jandal', 'Gumboot', 'Pavlova', 'Gull', 'Paddock', 'Ute', 'Trolley', 'Scone', 'Tarpaulin', 'Fencepost', 'Kettle', 'Crayfish', 'Woolshed', 'Letterbox', 'Possum', 'Barbecue', 'Mussel', 'Chilly Bin', 'Wheelbarrow', 'Panelbeater'];
export const makeName = (a: number, b: number) => `${NAME_A[((a % NAME_A.length) + NAME_A.length) % NAME_A.length]} ${NAME_B[((b % NAME_B.length) + NAME_B.length) % NAME_B.length]}`;
/** Marker colours by slot. Far apart in both hue and lightness, so they survive colour blindness and a busy court. */
export { SLOT_COLORS as HUMAN_COLORS } from '../../../shared/setup.ts';
export const HUMAN_MARKS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX'];
