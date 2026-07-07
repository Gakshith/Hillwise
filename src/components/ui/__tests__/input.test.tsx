// src/components/ui/__tests__/input.test.tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Input } from '@/components/ui/input';

describe('<Input />', () => {
  it('renders a label and forwards text changes', () => {
    const onChangeText = jest.fn();
    render(<Input label="Email" placeholder="you@example.com" onChangeText={onChangeText} />);
    expect(screen.getByText('Email')).toBeTruthy();
    fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'a@b.com');
    expect(onChangeText).toHaveBeenCalledWith('a@b.com');
  });
});
