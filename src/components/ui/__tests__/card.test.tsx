// src/components/ui/__tests__/card.test.tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Card } from '@/components/ui/card';

describe('<Card />', () => {
  it('renders children', () => {
    render(<Card><Text>Body</Text></Card>);
    expect(screen.getByText('Body')).toBeTruthy();
  });
  it('is pressable when onPress is given', () => {
    const onPress = jest.fn();
    render(<Card onPress={onPress}><Text>Tap</Text></Card>);
    fireEvent.press(screen.getByText('Tap'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('exposes a button role when pressable', () => {
    render(<Card onPress={() => {}}><Text>Tap</Text></Card>);
    expect(screen.getByRole('button')).toBeTruthy();
  });
});
