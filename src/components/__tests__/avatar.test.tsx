import { render } from '@testing-library/react-native';

import { Avatar, initialsOf } from '@/components/ui/avatar';

describe('initialsOf', () => {
  it('takes the first two letters uppercased', () => {
    expect(initialsOf('Alex Rider')).toBe('AL');
  });
  it('falls back to "?" when empty', () => {
    expect(initialsOf(null)).toBe('?');
    expect(initialsOf('')).toBe('?');
  });
});

describe('Avatar', () => {
  it('renders an initials circle when there is no photo url', () => {
    const { getByText } = render(<Avatar name="Alex Rider" />);
    getByText('AL');
  });
});
