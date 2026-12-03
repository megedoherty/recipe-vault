import { fireEvent, render, screen } from '@testing-library/react';

import ImagePicker from './ImagePicker';

describe('ImagePicker file upload', () => {
  beforeEach(() => {
    URL.createObjectURL = jest.fn(() => 'blob:preview');
    URL.revokeObjectURL = jest.fn();
  });

  const input = () => screen.getByTestId('image-file-input');
  const pick = (file: File) =>
    fireEvent.change(input(), { target: { files: [file] } });

  it('groups the controls under an Image heading', () => {
    render(<ImagePicker />);

    expect(screen.getByRole('group', { name: 'Image' })).toBeInTheDocument();
  });

  it('opens the file dialog from the Upload Image button', () => {
    render(<ImagePicker />);
    const click = jest.spyOn(input() as HTMLInputElement, 'click');

    fireEvent.click(screen.getByRole('button', { name: 'Upload Image' }));

    expect(click).toHaveBeenCalled();
  });

  const source = () =>
    (document.querySelector('input[name="imageSource"]') as HTMLInputElement)
      .value;
  const tile = () =>
    screen.getByAltText('Uploaded image').closest('button') as HTMLElement;

  it('shows the upload as a selected tile with its filename', () => {
    render(<ImagePicker initialValue="https://example.com/a.jpg" />);

    pick(new File(['x'], 'a.png', { type: 'image/png' }));

    expect(tile().className).toMatch(/selected/);
    expect(screen.getByText('a.png')).toBeInTheDocument();
    expect(source()).toBe('file');
    expect(screen.getByLabelText('Image URL')).toHaveValue('');
  });

  it('shows the URL again when the upload is removed', () => {
    render(<ImagePicker initialValue="https://example.com/a.jpg" />);
    pick(new File(['x'], 'a.png', { type: 'image/png' }));

    fireEvent.click(screen.getByRole('button', { name: 'Remove Upload' }));

    expect(screen.getByLabelText('Image URL')).toHaveValue(
      'https://example.com/a.jpg',
    );
  });

  it('switches back to the URL when the URL field is edited', () => {
    render(<ImagePicker />);
    pick(new File(['x'], 'a.png', { type: 'image/png' }));

    fireEvent.change(screen.getByLabelText('Image URL'), {
      target: { value: 'https://example.com/b.jpg' },
    });

    expect(source()).toBe('url');
    expect(tile().className).not.toMatch(/selected/);
  });

  it('removes the upload with Remove Upload', () => {
    render(<ImagePicker />);
    pick(new File(['x'], 'a.png', { type: 'image/png' }));

    fireEvent.click(screen.getByRole('button', { name: 'Remove Upload' }));

    expect(screen.queryByAltText('Uploaded image')).not.toBeInTheDocument();
    expect(source()).toBe('url');
  });

  it('leaves a kept upload out of the form while a URL is selected', () => {
    render(<ImagePicker initialValue="https://example.com/a.jpg" />);
    expect(input()).not.toBeDisabled();

    pick(new File(['x'], 'a.png', { type: 'image/png' }));
    expect(input()).not.toBeDisabled();

    fireEvent.change(screen.getByLabelText('Image URL'), {
      target: { value: 'https://example.com/b.jpg' },
    });
    expect(input()).toBeDisabled();

    fireEvent.click(tile());
    expect(input()).not.toBeDisabled();
  });

  it('re-enables the file input before opening the dialog for a replacement', () => {
    render(<ImagePicker initialValue="https://example.com/a.jpg" />);
    pick(new File(['x'], 'a.png', { type: 'image/png' }));
    fireEvent.change(screen.getByLabelText('Image URL'), {
      target: { value: 'https://example.com/b.jpg' },
    });
    const click = jest
      .spyOn(input() as HTMLInputElement, 'click')
      .mockImplementation(() => {
        expect(input()).not.toBeDisabled();
      });

    fireEvent.click(screen.getByRole('button', { name: 'Upload Image' }));

    expect(click).toHaveBeenCalled();
  });

  it('rejects unsupported file types', () => {
    render(<ImagePicker />);

    pick(new File(['x'], 'a.pdf', { type: 'application/pdf' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/choose a jpeg/i);
    expect(screen.queryByAltText('Uploaded image')).not.toBeInTheDocument();
  });

  it('rejects files over 4 MB', () => {
    render(<ImagePicker />);
    const big = new File(['x'], 'a.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 4 * 1024 * 1024 + 1 });

    pick(big);

    expect(screen.getByRole('alert')).toHaveTextContent(/4 MB/);
  });

  describe('image URL preview', () => {
    const url = 'https://example.com/a.jpg';
    const urlInput = () => screen.getByLabelText('Image URL');
    const urlTile = (name: string) =>
      screen.getByAltText(name).closest('button') as HTMLElement;

    it('shows the current image as a selected tile', () => {
      render(<ImagePicker initialValue={url} />);

      expect(urlTile('Current Image').className).toMatch(/selected/);
      expect(screen.getByText('Current Image')).toBeInTheDocument();
    });

    it('shows nothing when there is no image', () => {
      render(<ImagePicker />);

      expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });

    it('previews a typed URL only after the field loses focus', () => {
      render(<ImagePicker />);

      fireEvent.change(urlInput(), {
        target: { value: 'https://example.com/b.jpg' },
      });
      expect(screen.queryByAltText('Image from URL')).not.toBeInTheDocument();

      fireEvent.blur(urlInput());
      expect(urlTile('Image from URL').className).toMatch(/selected/);
    });

    it('ignores text that is not an http(s) URL', () => {
      render(<ImagePicker initialValue={url} />);

      fireEvent.change(urlInput(), { target: { value: 'not a url' } });
      fireEvent.blur(urlInput());

      expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });

    it('hides the tile when the image fails to load', () => {
      render(<ImagePicker initialValue={url} />);

      fireEvent.error(screen.getByAltText('Current Image'));

      expect(screen.queryByAltText('Current Image')).not.toBeInTheDocument();
    });

    it('does not duplicate an image that is already a thumbnail', () => {
      render(<ImagePicker initialValue={url} imageOptions={[url]} />);

      expect(screen.queryByAltText('Current Image')).not.toBeInTheDocument();
    });

    it('keeps the tile while the upload is selected and reselects the URL on click', () => {
      render(<ImagePicker initialValue={url} />);
      pick(new File(['x'], 'a.png', { type: 'image/png' }));
      fireEvent.blur(urlInput());

      expect(urlTile('Current Image').className).not.toMatch(/selected/);

      fireEvent.click(urlTile('Current Image'));

      expect(urlTile('Current Image').className).toMatch(/selected/);
      expect(source()).toBe('url');
      expect(urlInput()).toHaveValue(url);
    });
  });

  describe('with image options', () => {
    const options = ['https://a.test/1.jpg', 'https://a.test/2.jpg'];
    const thumb = (i: number) =>
      screen.getByAltText(`Recipe Image ${i}`).closest('button')!;

    it('lets the user switch between thumbnails and the upload without losing it', () => {
      render(<ImagePicker imageOptions={options} />);
      fireEvent.click(thumb(0));
      pick(new File(['x'], 'a.png', { type: 'image/png' }));
      expect(tile().className).toMatch(/selected/);
      expect(thumb(0).className).not.toMatch(/selected/);
      expect(source()).toBe('file');

      fireEvent.click(thumb(1));
      expect(thumb(1).className).toMatch(/selected/);
      expect(tile().className).not.toMatch(/selected/);
      expect(source()).toBe('url');
      expect(screen.getByLabelText('Image URL')).toHaveValue(options[1]);
      expect(screen.getByText('a.png')).toBeInTheDocument();

      fireEvent.click(tile());
      expect(tile().className).toMatch(/selected/);
      expect(source()).toBe('file');
    });

    it('restores the previous thumbnail selection when the upload is removed', () => {
      render(<ImagePicker imageOptions={options} />);
      fireEvent.click(thumb(0));
      pick(new File(['x'], 'a.png', { type: 'image/png' }));

      fireEvent.click(screen.getByRole('button', { name: 'Remove Upload' }));

      expect(thumb(0).className).toMatch(/selected/);
    });
  });
});
