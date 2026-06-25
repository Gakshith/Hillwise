import { render, fireEvent } from '@testing-library/react-native';
import { JoinButton } from '@/components/join-button';

describe('JoinButton', () => {
  it('shows Join then triggers onJoin when no membership and open policy', () => {
    const onJoin = jest.fn();
    const { getByText } = render(
      <JoinButton membership={null} joinPolicy="open" isFull={false} onJoin={onJoin} onLeave={() => {}} />,
    );
    fireEvent.press(getByText('Join ride'));
    expect(onJoin).toHaveBeenCalled();
  });
  it('shows "Request to join" under approval policy', () => {
    const { getByText } = render(
      <JoinButton membership={null} joinPolicy="approval" isFull={false} onJoin={() => {}} onLeave={() => {}} />,
    );
    getByText('Request to join');
  });
  it('shows "Join waitlist" when full and open', () => {
    const { getByText } = render(
      <JoinButton membership={null} joinPolicy="open" isFull onJoin={() => {}} onLeave={() => {}} />,
    );
    getByText('Join waitlist');
  });
  it('shows Leave when going and triggers onLeave', () => {
    const onLeave = jest.fn();
    const { getByText } = render(
      <JoinButton membership="going" joinPolicy="open" isFull={false} onJoin={() => {}} onLeave={onLeave} />,
    );
    fireEvent.press(getByText('Leave ride'));
    expect(onLeave).toHaveBeenCalled();
  });
  it('shows pending/waitlisted status labels', () => {
    const { getByText, rerender } = render(
      <JoinButton membership="pending" joinPolicy="approval" isFull={false} onJoin={() => {}} onLeave={() => {}} />,
    );
    getByText('Request pending');
    rerender(<JoinButton membership="waitlisted" joinPolicy="open" isFull onJoin={() => {}} onLeave={() => {}} />);
    getByText('On waitlist · Leave');
  });
});
