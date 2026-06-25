// State-aware primary action for a ride detail screen.
import { Button } from '@/components/ui/button';
import type { JoinPolicy, MemberStatus } from '@/lib/ride-types';

type Props = {
  membership: MemberStatus | null;
  joinPolicy: JoinPolicy;
  isFull: boolean;
  onJoin: () => void;
  onLeave: () => void;
  loading?: boolean;
};

export function JoinButton({ membership, joinPolicy, isFull, onJoin, onLeave, loading }: Props) {
  if (membership === 'going') {
    return <Button label="Leave ride" variant="secondary" onPress={onLeave} loading={loading} />;
  }
  if (membership === 'pending') {
    return <Button label="Request pending" variant="secondary" disabled onPress={() => {}} />;
  }
  if (membership === 'waitlisted') {
    return <Button label="On waitlist · Leave" variant="secondary" onPress={onLeave} loading={loading} />;
  }
  // no active membership (null / left / removed / declined)
  const label =
    joinPolicy === 'approval' ? 'Request to join' : isFull ? 'Join waitlist' : 'Join ride';
  return <Button label={label} onPress={onJoin} loading={loading} />;
}
