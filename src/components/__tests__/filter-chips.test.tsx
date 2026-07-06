import { fireEvent, render, screen } from '@testing-library/react-native';

import { FilterChips } from '@/components/filter-chips';

const baseProps = {
  radiusMi: 19,
  filters: {},
  onChange: () => {},
};

describe('<FilterChips />', () => {
  it('calls onPlanNew when the "+ Plan New" chip is pressed', () => {
    const onPlanNew = jest.fn();
    render(<FilterChips {...baseProps} onPlanNew={onPlanNew} />);
    fireEvent.press(screen.getByText('+ Plan New'));
    expect(onPlanNew).toHaveBeenCalledTimes(1);
  });
});
