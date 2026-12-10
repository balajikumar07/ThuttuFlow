import { TabPlaceholder } from '@/components/tabs/TabPlaceholder';
import { copy } from '@/copy';

export default function Accounts() {
  return <TabPlaceholder title={copy.tabs.accountsTitle} icon="card" />;
}
