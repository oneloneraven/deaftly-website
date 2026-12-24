const form = document.querySelector("#tester-link");
const token = form?.querySelector('input[name="token"]');

if (form instanceof HTMLFormElement && token instanceof HTMLInputElement) {
  // The token is after the # so that it never reaches a server until the button is pressed.
  const read = () => {
    token.value = location.hash.slice(1);
  };
  read();
  window.addEventListener("hashchange", read);
  form.hidden = false;
}
