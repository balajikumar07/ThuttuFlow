import { TabPlaceholder } from '@/components/tabs/TabPlaceholder';
import { copy } from '@/copy';

export default function Borrowed() {
  return <TabPlaceholder title={copy.tabs.borrowedTitle} icon="hour" />;
}
