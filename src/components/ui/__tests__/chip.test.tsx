// src/components/ui/__tests__/chip.test.tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Chip } from '@/components/ui/chip';

describe('<Chip />', () => {
  it('renders label and fires onPress', () => {
    const onPress = jest.fn();
    render(<Chip label="Difficulty" onPress={onPress} />);
    fireEvent.press(screen.getByText('Difficulty'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('renders selected state', () => {
    render(<Chip label="Type" selected onPress={() => {}} />);
    expect(screen.getByText('Type')).toBeTruthy();
  });
});
