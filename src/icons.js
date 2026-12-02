// One consistent line-icon set (Lucide, open source) instead of emoji.
import {
  Carrot, Milk, Wheat, CookingPot, Croissant, Fish, Cookie, Coffee, Snowflake, SprayCan, Droplets, ShoppingBag,
  ShoppingCart, ShoppingBasket, CircleCheck, Bell, Users, Ellipsis, Plus, Share, Globe, Languages, ListTodo, Download,
  MessageCircle, Smartphone, Pencil, LogOut, AlarmClock, Repeat, FileSpreadsheet, DatabaseBackup, X, Check,
} from 'lucide-static';

const SET = {
  veg: Carrot, dairy: Milk, grains: Wheat, spices: CookingPot, bakery: Croissant, meat: Fish, snacks: Cookie,
  drinks: Coffee, frozen: Snowflake, household: SprayCan, care: Droplets, other: ShoppingBag,
  cart: ShoppingCart, basket: ShoppingBasket, allDone: CircleCheck, bell: Bell, people: Users, more: Ellipsis,
  plus: Plus, share: Share, globe: Globe, language: Languages, lists: ListTodo, download: Download,
  message: MessageCircle, phone: Smartphone, edit: Pencil, signout: LogOut, alarm: AlarmClock, repeat: Repeat,
  csv: FileSpreadsheet, backup: DatabaseBackup, close: X, check: Check,
};

/** Returns inline SVG markup for an icon; `cls` adds a size/color class. */
export function icon(name, cls = '') {
  const svg = SET[name] || SET.other;
  return svg.replace(/class="[^"]*"/, `class="ico ${cls}" aria-hidden="true" focusable="false"`);
}
