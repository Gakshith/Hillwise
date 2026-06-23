import { fireEvent, render, screen } from '@testing-library/react-native';

import { VehiclePicker } from '@/components/vehicle-picker';

describe('<VehiclePicker />', () => {
  it('renders every vehicle option', () => {
    render(<VehiclePicker value="bike" onChange={() => {}} />);
    expect(screen.getByText('Bike')).toBeTruthy();
    expect(screen.getByText('E-bike')).toBeTruthy();
    expect(screen.getByText('Scooter')).toBeTruthy();
    expect(screen.getByText('Walk')).toBeTruthy();
  });

  it('calls onChange with the chosen vehicle', () => {
    const onChange = jest.fn();
    render(<VehiclePicker value="bike" onChange={onChange} />);
    fireEvent.press(screen.getByText('Walk'));
    expect(onChange).toHaveBeenCalledWith('walk');
  });
});
