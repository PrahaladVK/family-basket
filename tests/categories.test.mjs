// Items typed in English, romanised Indian words, or Indian scripts land in the right section.
import { guessCategory, normName } from '../src/categories.js';

const cases = {
  'Milk': 'dairy', '2 kg atta': 'grains', 'दूध': 'dairy', 'पनीर 200g': 'dairy', 'பால்': 'dairy', 'பாலை': 'dairy',
  'పాలు': 'dairy', 'ಹಾಲು': 'dairy', 'പാൽ': 'dairy', 'দুধ': 'dairy', 'દૂધ': 'dairy', 'ਦੁੱਧ': 'dairy', 'କ୍ଷୀର': 'dairy',
  'دودھ': 'dairy', 'चावल': 'grains', 'அரிசி': 'grains', 'బియ్యం': 'grains', 'ತೊಗರಿ ಬೇಳೆ': 'grains', 'টমেটো': 'veg',
  'ਪਿਆਜ਼': 'veg', 'தக்காளி': 'veg', 'ఉల్లిపాయలు': 'veg', 'नारियल तेल': 'spices', 'വെളിച്ചെണ്ണ': 'spices',
  'coconut oil': 'spices', 'Ice cream': 'frozen', 'chilli powder': 'spices', 'चिकन': 'meat', 'மீன்': 'meat',
  'चाय पत्ती': 'drinks', 'साबुन': 'household', 'Dish soap': 'household', 'shampoo': 'care', 'Bread': 'bakery',
  'ᱫᱩᱫᱷ': 'dairy', 'ꯉꯥ': 'meat', 'tamatar': 'veg', 'doodh': 'dairy', 'Rice': 'grains', 'price list': 'other',
  'नमकीन': 'snacks', 'दालचीनी': 'spices', 'Batteries': 'household', 'Eggs': 'dairy', 'Tomatoes': 'veg',
};
let bad = 0;
for (const [name, want] of Object.entries(cases)) {
  const got = guessCategory(name);
  if (got !== want) { bad++; console.log(`✗ ${name} → ${got} (expected ${want})`); }
}
const sameMilk = normName('  Milk ') === normName('milk');
const sameNfd = normName('दूध') === normName('दूध'.normalize('NFD'));
if (!sameMilk || !sameNfd) { bad++; console.log('✗ duplicate check normalisation'); }
console.log(bad ? `${bad} wrong` : `✓ all ${Object.keys(cases).length} items sorted correctly; duplicates detected in any script`);
process.exit(bad ? 1 : 0);
