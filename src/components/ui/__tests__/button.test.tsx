import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from '@/components/ui/button';

describe('<Button />', () => {
  it('renders label and fires onPress', () => {
    const onPress = jest.fn();
    render(<Button label="Save" onPress={onPress} />);
    fireEvent.press(screen.getByText('Save'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('does not fire onPress when disabled', () => {
    const onPress = jest.fn();
    render(<Button label="Save" onPress={onPress} disabled />);
    fireEvent.press(screen.getByText('Save'));
    expect(onPress).not.toHaveBeenCalled();
  });
  it('does not fire onPress when loading', () => {
    const onPress = jest.fn();
    render(<Button label="Save" onPress={onPress} loading />);
    // label hidden while loading; press the button role
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
  it('renders danger and ghost variants without crashing', () => {
    // ponytail: use per-render queries; screen tracks only the last render in RNTL 13
    const { getByText: getDelete } = render(<Button label="Delete" onPress={() => {}} variant="danger" />);
    const { getByText: getCancel } = render(<Button label="Cancel" onPress={() => {}} variant="ghost" />);
    expect(getDelete('Delete')).toBeTruthy();
    expect(getCancel('Cancel')).toBeTruthy();
  });
});
