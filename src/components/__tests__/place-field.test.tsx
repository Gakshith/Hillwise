import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { PlaceField } from '@/components/place-field';

const place = { label: 'Twin Peaks, San Francisco', lng: -122.4477, lat: 37.7544 };

describe('<PlaceField />', () => {
  it('shows suggestions for a searchable query once focused, and fires onSelect', async () => {
    const search = jest.fn().mockResolvedValue([place]);
    const onSelect = jest.fn();
    render(
      <PlaceField
        label="To"
        value="twin"
        onChangeText={() => {}}
        onSelect={onSelect}
        search={search}
      />,
    );

    fireEvent(screen.getByDisplayValue('twin'), 'focus');
    await waitFor(() => expect(screen.getByText(place.label)).toBeTruthy());
    expect(search).toHaveBeenCalledWith('twin');

    fireEvent.press(screen.getByText(place.label));
    expect(onSelect).toHaveBeenCalledWith(place);
  });

  it('does NOT show suggestions while the field is unfocused, even with text', async () => {
    // Regression: two waypoint fields both showed dropdowns at once because
    // visibility was driven only by value, not by focus.
    const search = jest.fn().mockResolvedValue([place]);
    render(
      <PlaceField
        label="From"
        value="twin"
        onChangeText={() => {}}
        onSelect={() => {}}
        search={search}
      />,
    );
    // No focus event fired — the dropdown must stay closed.
    await new Promise((r) => setTimeout(r, 350));
    expect(screen.queryByText(place.label)).toBeNull();
  });

  it('does not search for queries under 3 characters', async () => {
    const search = jest.fn().mockResolvedValue([]);
    render(
      <PlaceField
        label="To"
        value="tw"
        onChangeText={() => {}}
        onSelect={() => {}}
        search={search}
      />,
    );
    fireEvent(screen.getByDisplayValue('tw'), 'focus');
    await new Promise((r) => setTimeout(r, 350));
    expect(search).not.toHaveBeenCalled();
  });
});
