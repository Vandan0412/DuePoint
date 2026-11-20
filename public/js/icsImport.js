/**
 * public/js/icsImport.js
 * Imports the college timetable file (.rtf):
 *   1. Shows the chosen file name.
 *   2. Reads the file in the browser with FileReader (no upload library needed).
 *   3. Sends { fileName, fileText } as JSON to POST /ics/import and shows the JSON result.
 */
const form = document.getElementById('ics-form');
const fileInput = document.getElementById('ics-file');
const fileLabelText = document.querySelector('.file-drop-text');
const statusText = document.getElementById('ics-status');
const submitButton = document.getElementById('ics-submit');
// Only the calendar page has the import form
if (form && fileInput) {
  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

  function setStatus(message, type) {
    statusText.textContent = message;
    statusText.className = `ics-status ${type ? `ics-status-${type}` : ''}`;
  }

  // Wraps FileReader in a Promise so it can be used with async/await
  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }

  // Show the selected file name (dynamic DOM update)
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    fileLabelText.textContent = file ? `📄 ${file.name}` : 'Choose your timetable .rtf file…';
    setStatus('', '');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = fileInput.files[0];

    // --- Client-side validation ---
    if (!file) {
      setStatus('Please choose a timetable file first.', 'error');
      return;
    }
    if (!/\.rtf$/i.test(file.name)) {
      setStatus('Only your college timetable .rtf file can be imported.', 'error');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setStatus('That file is larger than 5 MB.', 'error');
      return;
    }

    submitButton.disabled = true;
    setStatus('Importing…', '');

    try {
      const fileText = await readFileAsText(file);
      const response = await fetch('/ics/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ fileName: file.name, fileText })
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        setStatus(result.error || 'Import failed.', 'error');
        submitButton.disabled = false;
        return;
      }

      const skippedText = result.skipped ? ` (${result.skipped} already existed)` : '';
      setStatus(`Imported ${result.imported} event(s)${skippedText}. Refreshing…`, 'success');
      setTimeout(() => window.location.reload(), 800);
    } catch (error) {
      setStatus('Something went wrong while importing. Please try again.', 'error');
      submitButton.disabled = false;
    }
  });
}
