(function () {
  const THEME_KEY = 'theme';
  const USERS_ENDPOINT = '/api/users';
  const LOGOUT_ENDPOINT = '/api/auth/logout';
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const WHOLE_NUMBER_REGEX = /^\d+$/;
  const ALLOWED_STATUSES = ['Active', 'Inactive'];
  const DEFAULT_STATUS = 'Active';
  const AVATAR_VARIANTS = 5;
  const SUCCESS_POPUP_DURATION_MS = 3000;

  const root = document.documentElement;
  const themeToggle = document.getElementById('theme-toggle');
  const logoutButton = document.getElementById('logout-button');
  const openAddModalButton = document.getElementById('open-add-modal');

  const countTotal = document.getElementById('count-total');
  const countActive = document.getElementById('count-active');
  const countInactive = document.getElementById('count-inactive');
  const directoryCaption = document.getElementById('directory-caption');

  const loadingState = document.getElementById('loading-state');
  const emptyState = document.getElementById('empty-state');
  const errorState = document.getElementById('error-state');
  const errorMessage = document.getElementById('error-message');
  const retryButton = document.getElementById('retry-button');
  const tableWrapper = document.getElementById('table-wrapper');
  const usersTbody = document.getElementById('users-tbody');

  const resultModal = document.getElementById('result-modal');
  const resultIcon = document.getElementById('result-icon');
  const resultModalTitle = document.getElementById('result-modal-title');
  const resultModalMessage = document.getElementById('result-modal-message');
  const resultOkButton = document.getElementById('result-ok-button');

  const addModal = document.getElementById('add-modal');
  const addUserForm = document.getElementById('add-user-form');
  const addNameInput = document.getElementById('add-user-name');
  const addEmailInput = document.getElementById('add-user-email');
  const addAgeInput = document.getElementById('add-user-age');
  const addStatusSelect = document.getElementById('add-user-status');
  const addNameError = document.getElementById('add-name-error');
  const addEmailError = document.getElementById('add-email-error');
  const addAgeError = document.getElementById('add-age-error');
  const addStatusError = document.getElementById('add-status-error');
  const addFormError = document.getElementById('add-form-error');
  const addCancelButton = document.getElementById('add-cancel-button');
  const addSaveButton = document.getElementById('add-save-button');

  const editModal = document.getElementById('edit-modal');
  const editUserForm = document.getElementById('edit-user-form');
  const editNameInput = document.getElementById('edit-user-name');
  const editEmailInput = document.getElementById('edit-user-email');
  const editAgeInput = document.getElementById('edit-user-age');
  const editStatusSelect = document.getElementById('edit-user-status');
  const editNameError = document.getElementById('edit-name-error');
  const editEmailError = document.getElementById('edit-email-error');
  const editAgeError = document.getElementById('edit-age-error');
  const editStatusError = document.getElementById('edit-status-error');
  const editFormError = document.getElementById('edit-form-error');
  const editCancelButton = document.getElementById('edit-cancel-button');
  const editSaveButton = document.getElementById('edit-save-button');

  const deleteModal = document.getElementById('delete-modal');
  const deleteModalMessage = document.getElementById('delete-modal-message');
  const deleteError = document.getElementById('delete-error');
  const deleteCancelButton = document.getElementById('delete-cancel-button');
  const deleteConfirmButton = document.getElementById('delete-confirm-button');

  let activeEditUserId = null;
  let activeDeleteUser = null;
  let lastTriggerButton = null;
  let lastFocusBeforeResult = null;
  let resultAutoCloseTimer = null;
  let isAddSaving = false;
  let isEditSaving = false;
  let isDeleting = false;

  function getCurrentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    themeToggle.setAttribute('aria-pressed', String(isDark));
    themeToggle.setAttribute(
      'aria-label',
      isDark ? 'Switch to light mode' : 'Switch to dark mode'
    );
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (err) {
      // Ignore storage errors so theme toggling still works for the session.
    }
  }

  function clearResultAutoCloseTimer() {
    if (resultAutoCloseTimer !== null) {
      clearTimeout(resultAutoCloseTimer);
      resultAutoCloseTimer = null;
    }
  }

  function showResultPopup({ title, message, type, returnFocusTo }) {
    clearResultAutoCloseTimer();

    const isError = type === 'error';
    lastFocusBeforeResult =
      returnFocusTo || (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    resultModal.setAttribute('role', isError ? 'alertdialog' : 'dialog');
    resultIcon.className = isError ? 'result-icon is-error' : 'result-icon is-success';
    resultModalTitle.textContent = title;
    resultModalMessage.textContent = message;
    resultModal.hidden = false;
    resultOkButton.focus();

    if (!isError) {
      resultAutoCloseTimer = setTimeout(closeResultPopup, SUCCESS_POPUP_DURATION_MS);
    }
  }

  function closeResultPopup() {
    if (resultModal.hidden) {
      return;
    }
    clearResultAutoCloseTimer();
    resultModal.hidden = true;

    const target = lastFocusBeforeResult;
    lastFocusBeforeResult = null;
    if (target && target.isConnected) {
      target.focus();
    } else if (openAddModalButton && openAddModalButton.isConnected) {
      openAddModalButton.focus();
    }
  }

  function normalizeStatus(rawStatus) {
    if (typeof rawStatus === 'string' && ALLOWED_STATUSES.includes(rawStatus)) {
      return rawStatus;
    }
    return DEFAULT_STATUS;
  }

  function getInitials(name) {
    const parts = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) {
      return '?';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getAvatarVariant(seed) {
    const text = String(seed || '');
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) {
      hash = (hash * 31 + text.charCodeAt(i)) % 100000;
    }
    return Math.abs(hash) % AVATAR_VARIANTS;
  }

  function updateSummaryCounts(users) {
    let active = 0;
    let inactive = 0;

    users.forEach((user) => {
      const status = normalizeStatus(user.status);
      if (status === 'Active') {
        active += 1;
      } else if (status === 'Inactive') {
        inactive += 1;
      }
    });

    countTotal.textContent = String(users.length);
    countActive.textContent = String(active);
    countInactive.textContent = String(inactive);
  }

  function resetSummaryCounts() {
    countTotal.textContent = '0';
    countActive.textContent = '0';
    countInactive.textContent = '0';
  }

  function showState(activeState) {
    loadingState.hidden = activeState !== 'loading';
    emptyState.hidden = activeState !== 'empty';
    errorState.hidden = activeState !== 'error';
    tableWrapper.hidden = activeState !== 'table';
  }

  function renderUsers(users) {
    usersTbody.textContent = '';

    users.forEach((user) => {
      const tr = document.createElement('tr');
      const nameText = user.name == null ? '' : String(user.name);
      const emailText = user.email == null ? '' : String(user.email);
      const ageText = user.age == null ? '' : String(user.age);
      const statusText = normalizeStatus(user.status);

      const userTd = document.createElement('td');
      userTd.className = 'cell-user';
      userTd.setAttribute('data-label', 'User');

      const identity = document.createElement('div');
      identity.className = 'user-identity';

      const avatar = document.createElement('span');
      avatar.className = `avatar avatar-${getAvatarVariant(nameText || emailText)}`;
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = getInitials(nameText);

      const meta = document.createElement('div');
      meta.className = 'user-meta';

      const nameEl = document.createElement('span');
      nameEl.className = 'user-name';
      nameEl.textContent = nameText;

      const emailEl = document.createElement('span');
      emailEl.className = 'user-email';
      emailEl.textContent = emailText;

      meta.appendChild(nameEl);
      meta.appendChild(emailEl);
      identity.appendChild(avatar);
      identity.appendChild(meta);
      userTd.appendChild(identity);

      const statusTd = document.createElement('td');
      statusTd.className = 'col-status';
      statusTd.setAttribute('data-label', 'Status');

      const badge = document.createElement('span');
      badge.className = `status-badge status-${statusText.toLowerCase()}`;
      badge.textContent = statusText;
      statusTd.appendChild(badge);

      const ageTd = document.createElement('td');
      ageTd.className = 'col-age';
      ageTd.setAttribute('data-label', 'Age');
      ageTd.textContent = ageText;

      const actionsTd = document.createElement('td');
      actionsTd.className = 'col-actions';
      actionsTd.setAttribute('data-label', 'Actions');

      const actionsGroup = document.createElement('div');
      actionsGroup.className = 'row-actions';

      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'action-button';
      editButton.textContent = 'Edit';
      editButton.setAttribute('aria-label', `Edit ${nameText}`);
      editButton.addEventListener('click', () => openEditModal(user, editButton));

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'action-button action-delete';
      deleteButton.textContent = 'Delete';
      deleteButton.setAttribute('aria-label', `Delete ${nameText}`);
      deleteButton.addEventListener('click', () => openDeleteModal(user, deleteButton));

      actionsGroup.appendChild(editButton);
      actionsGroup.appendChild(deleteButton);
      actionsTd.appendChild(actionsGroup);

      tr.appendChild(userTd);
      tr.appendChild(statusTd);
      tr.appendChild(ageTd);
      tr.appendChild(actionsTd);

      usersTbody.appendChild(tr);
    });
  }

  async function extractErrorMessage(response) {
    let serverMessage = `Request failed with status ${response.status}.`;
    try {
      const errorBody = await response.json();
      if (errorBody && typeof errorBody.error === 'string' && errorBody.error.trim()) {
        serverMessage = errorBody.error;
      }
    } catch (parseError) {
      // Keep the HTTP status message if the error body is not JSON.
    }
    return serverMessage;
  }

  async function loadUsers() {
    showState('loading');
    directoryCaption.textContent = 'Loading...';

    try {
      const response = await fetch(USERS_ENDPOINT, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (response.status === 401) {
        window.location.replace('/login');
        return;
      }

      if (!response.ok) {
        const message = await extractErrorMessage(response);
        throw new Error(message);
      }

      const users = await response.json();
      if (!Array.isArray(users)) {
        throw new Error('Unexpected response format from the server.');
      }

      updateSummaryCounts(users);

      if (users.length === 0) {
        directoryCaption.textContent = '0 users';
        showState('empty');
        return;
      }

      renderUsers(users);
      const noun = users.length === 1 ? 'user' : 'users';
      directoryCaption.textContent = `${users.length} ${noun}`;
      showState('table');
    } catch (err) {
      resetSummaryCounts();
      errorMessage.textContent =
        err instanceof Error && err.message
          ? err.message
          : 'An unexpected error occurred while fetching users.';
      directoryCaption.textContent = 'Unavailable';
      showState('error');
    }
  }

  function setFieldError(input, errorEl, message) {
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      input.removeAttribute('aria-invalid');
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }

  function setModalError(errorEl, message) {
    if (message) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }

  function clearFieldErrors(inputs, errors) {
    setFieldError(inputs.name, errors.name, '');
    setFieldError(inputs.email, errors.email, '');
    setFieldError(inputs.age, errors.age, '');
    setFieldError(inputs.status, errors.status, '');
  }

  function validateUserFields(inputs, errors) {
    clearFieldErrors(inputs, errors);

    let isValid = true;
    let firstInvalidInput = null;

    const trimmedName = inputs.name.value.trim();
    if (!trimmedName) {
      setFieldError(inputs.name, errors.name, 'Name is required.');
      isValid = false;
      firstInvalidInput = firstInvalidInput || inputs.name;
    } else if (trimmedName.length < 2 || trimmedName.length > 50) {
      setFieldError(inputs.name, errors.name, 'Name must be between 2 and 50 characters.');
      isValid = false;
      firstInvalidInput = firstInvalidInput || inputs.name;
    }

    const normalizedEmail = inputs.email.value.trim().toLowerCase();
    if (!normalizedEmail) {
      setFieldError(inputs.email, errors.email, 'Email is required.');
      isValid = false;
      firstInvalidInput = firstInvalidInput || inputs.email;
    } else if (!EMAIL_REGEX.test(normalizedEmail)) {
      setFieldError(inputs.email, errors.email, 'Enter a valid email address.');
      isValid = false;
      firstInvalidInput = firstInvalidInput || inputs.email;
    }

    const rawAge = inputs.age.value.trim();
    let parsedAge = null;
    if (!rawAge) {
      setFieldError(inputs.age, errors.age, 'Age is required.');
      isValid = false;
      firstInvalidInput = firstInvalidInput || inputs.age;
    } else if (!WHOLE_NUMBER_REGEX.test(rawAge)) {
      setFieldError(inputs.age, errors.age, 'Age must be a positive whole number.');
      isValid = false;
      firstInvalidInput = firstInvalidInput || inputs.age;
    } else {
      parsedAge = Number(rawAge);
      if (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) {
        setFieldError(inputs.age, errors.age, 'Age must be an integer between 1 and 120.');
        isValid = false;
        firstInvalidInput = firstInvalidInput || inputs.age;
      }
    }

    const selectedStatus = inputs.status.value;
    if (!ALLOWED_STATUSES.includes(selectedStatus)) {
      setFieldError(
        inputs.status,
        errors.status,
        `Status must be one of: ${ALLOWED_STATUSES.join(', ')}.`
      );
      isValid = false;
      firstInvalidInput = firstInvalidInput || inputs.status;
    }

    if (firstInvalidInput) {
      firstInvalidInput.focus();
    }

    if (!isValid) {
      return null;
    }

    return {
      name: trimmedName,
      email: normalizedEmail,
      age: parsedAge,
      status: selectedStatus,
    };
  }

  function restoreTriggerFocus() {
    if (lastTriggerButton && lastTriggerButton.isConnected) {
      lastTriggerButton.focus();
    }
    lastTriggerButton = null;
  }

  const addInputs = {
    name: addNameInput,
    email: addEmailInput,
    age: addAgeInput,
    status: addStatusSelect,
  };
  const addErrors = {
    name: addNameError,
    email: addEmailError,
    age: addAgeError,
    status: addStatusError,
  };
  const editInputs = {
    name: editNameInput,
    email: editEmailInput,
    age: editAgeInput,
    status: editStatusSelect,
  };
  const editErrors = {
    name: editNameError,
    email: editEmailError,
    age: editAgeError,
    status: editStatusError,
  };

  function openAddModal() {
    lastTriggerButton = openAddModalButton;
    addUserForm.reset();
    addStatusSelect.value = DEFAULT_STATUS;
    clearFieldErrors(addInputs, addErrors);
    setModalError(addFormError, '');
    addModal.hidden = false;
    addNameInput.focus();
  }

  function closeAddModal() {
    if (isAddSaving) {
      return;
    }
    addModal.hidden = true;
    clearFieldErrors(addInputs, addErrors);
    setModalError(addFormError, '');
    restoreTriggerFocus();
  }

  function openEditModal(user, triggerButton) {
    activeEditUserId = user.id;
    lastTriggerButton = triggerButton || null;
    editNameInput.value = user.name == null ? '' : String(user.name);
    editEmailInput.value = user.email == null ? '' : String(user.email);
    editAgeInput.value = user.age == null ? '' : String(user.age);
    editStatusSelect.value = normalizeStatus(user.status);
    clearFieldErrors(editInputs, editErrors);
    setModalError(editFormError, '');
    editModal.hidden = false;
    editNameInput.focus();
  }

  function closeEditModal() {
    if (isEditSaving) {
      return;
    }
    editModal.hidden = true;
    activeEditUserId = null;
    clearFieldErrors(editInputs, editErrors);
    setModalError(editFormError, '');
    restoreTriggerFocus();
  }

  function openDeleteModal(user, triggerButton) {
    activeDeleteUser = user;
    lastTriggerButton = triggerButton || null;
    const displayName = user.name == null ? 'this user' : String(user.name);
    deleteModalMessage.textContent = `Are you sure you want to delete "${displayName}"? This action cannot be undone.`;
    setModalError(deleteError, '');
    deleteModal.hidden = false;
    deleteCancelButton.focus();
  }

  function closeDeleteModal() {
    if (isDeleting) {
      return;
    }
    deleteModal.hidden = true;
    activeDeleteUser = null;
    setModalError(deleteError, '');
    restoreTriggerFocus();
  }

  async function handleAddUserSubmit(event) {
    event.preventDefault();
    if (isAddSaving) {
      return;
    }

    setModalError(addFormError, '');
    const payload = validateUserFields(addInputs, addErrors);
    if (!payload) {
      return;
    }

    isAddSaving = true;
    addSaveButton.disabled = true;
    addCancelButton.disabled = true;
    addSaveButton.textContent = 'Saving...';

    try {
      const response = await fetch(USERS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        window.location.replace('/login');
        return;
      }

      if (!response.ok) {
        const message = await extractErrorMessage(response);
        throw new Error(message);
      }

      const createdUser = await response.json();
      isAddSaving = false;
      addModal.hidden = true;
      addUserForm.reset();
      addStatusSelect.value = DEFAULT_STATUS;
      clearFieldErrors(addInputs, addErrors);
      setModalError(addFormError, '');
      const returnFocusTarget = lastTriggerButton || openAddModalButton;
      lastTriggerButton = null;

      await loadUsers();
      const createdName =
        createdUser && typeof createdUser.name === 'string' && createdUser.name.trim()
          ? createdUser.name.trim()
          : payload.name;
      showResultPopup({
        title: 'User created',
        message: `Successfully created "${createdName}".`,
        type: 'success',
        returnFocusTo: returnFocusTarget,
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Could not add user. Please try again.';
      setModalError(addFormError, message);
      showResultPopup({
        title: 'Something went wrong',
        message,
        type: 'error',
        returnFocusTo: addNameInput,
      });
    } finally {
      isAddSaving = false;
      addSaveButton.disabled = false;
      addCancelButton.disabled = false;
      addSaveButton.textContent = 'Add user';
    }
  }

  async function handleEditUserSubmit(event) {
    event.preventDefault();
    if (isEditSaving || activeEditUserId == null) {
      return;
    }

    setModalError(editFormError, '');
    const payload = validateUserFields(editInputs, editErrors);
    if (!payload) {
      return;
    }

    isEditSaving = true;
    editSaveButton.disabled = true;
    editCancelButton.disabled = true;
    editSaveButton.textContent = 'Saving...';

    try {
      const response = await fetch(
        `${USERS_ENDPOINT}/${encodeURIComponent(activeEditUserId)}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      if (response.status === 401) {
        window.location.replace('/login');
        return;
      }

      if (!response.ok) {
        const message = await extractErrorMessage(response);
        throw new Error(message);
      }

      const updatedUser = await response.json();
      isEditSaving = false;
      editModal.hidden = true;
      activeEditUserId = null;
      clearFieldErrors(editInputs, editErrors);
      setModalError(editFormError, '');
      lastTriggerButton = null;

      await loadUsers();
      const updatedName =
        updatedUser && typeof updatedUser.name === 'string' && updatedUser.name.trim()
          ? updatedUser.name.trim()
          : payload.name;
      showResultPopup({
        title: 'User updated',
        message: `Successfully updated "${updatedName}".`,
        type: 'success',
        returnFocusTo: openAddModalButton,
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Could not update user. Please try again.';
      setModalError(editFormError, message);
      showResultPopup({
        title: 'Something went wrong',
        message,
        type: 'error',
        returnFocusTo: editNameInput,
      });
    } finally {
      isEditSaving = false;
      editSaveButton.disabled = false;
      editCancelButton.disabled = false;
      editSaveButton.textContent = 'Save changes';
    }
  }

  async function handleDeleteConfirm() {
    if (isDeleting || !activeDeleteUser) {
      return;
    }

    const userId = activeDeleteUser.id;
    const deletedName =
      activeDeleteUser.name == null ? 'User' : String(activeDeleteUser.name);

    isDeleting = true;
    deleteConfirmButton.disabled = true;
    deleteCancelButton.disabled = true;
    deleteConfirmButton.textContent = 'Deleting...';
    setModalError(deleteError, '');

    try {
      const response = await fetch(`${USERS_ENDPOINT}/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
        },
      });

      if (response.status === 401) {
        window.location.replace('/login');
        return;
      }

      if (!response.ok) {
        const message = await extractErrorMessage(response);
        throw new Error(message);
      }

      isDeleting = false;
      deleteModal.hidden = true;
      activeDeleteUser = null;
      setModalError(deleteError, '');
      lastTriggerButton = null;

      await loadUsers();
      showResultPopup({
        title: 'User deleted',
        message: `Successfully deleted "${deletedName}".`,
        type: 'success',
        returnFocusTo: openAddModalButton,
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Could not delete user. Please try again.';
      setModalError(deleteError, message);
      showResultPopup({
        title: 'Something went wrong',
        message,
        type: 'error',
        returnFocusTo: deleteCancelButton,
      });
    } finally {
      isDeleting = false;
      deleteConfirmButton.disabled = false;
      deleteCancelButton.disabled = false;
      deleteConfirmButton.textContent = 'Delete';
    }
  }

  applyTheme(getCurrentTheme());

  async function handleLogout() {
    logoutButton.disabled = true;
    try {
      await fetch(LOGOUT_ENDPOINT, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
        },
      });
    } finally {
      window.location.replace('/login');
    }
  }

  themeToggle.addEventListener('click', () => {
    const nextTheme = getCurrentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    saveTheme(nextTheme);
  });

  logoutButton.addEventListener('click', handleLogout);
  openAddModalButton.addEventListener('click', openAddModal);
  addUserForm.addEventListener('submit', handleAddUserSubmit);
  editUserForm.addEventListener('submit', handleEditUserSubmit);
  addCancelButton.addEventListener('click', closeAddModal);
  editCancelButton.addEventListener('click', closeEditModal);
  deleteCancelButton.addEventListener('click', closeDeleteModal);
  deleteConfirmButton.addEventListener('click', handleDeleteConfirm);
  resultOkButton.addEventListener('click', closeResultPopup);

  addModal.addEventListener('click', (event) => {
    if (event.target === addModal) {
      closeAddModal();
    }
  });

  editModal.addEventListener('click', (event) => {
    if (event.target === editModal) {
      closeEditModal();
    }
  });

  deleteModal.addEventListener('click', (event) => {
    if (event.target === deleteModal) {
      closeDeleteModal();
    }
  });

  resultModal.addEventListener('click', (event) => {
    if (event.target === resultModal) {
      closeResultPopup();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') {
      return;
    }
    if (!resultModal.hidden) {
      closeResultPopup();
    } else if (!addModal.hidden) {
      closeAddModal();
    } else if (!editModal.hidden) {
      closeEditModal();
    } else if (!deleteModal.hidden) {
      closeDeleteModal();
    }
  });

  addNameInput.addEventListener('input', () => setFieldError(addNameInput, addNameError, ''));
  addEmailInput.addEventListener('input', () => setFieldError(addEmailInput, addEmailError, ''));
  addAgeInput.addEventListener('input', () => setFieldError(addAgeInput, addAgeError, ''));
  addStatusSelect.addEventListener('change', () => setFieldError(addStatusSelect, addStatusError, ''));

  editNameInput.addEventListener('input', () => setFieldError(editNameInput, editNameError, ''));
  editEmailInput.addEventListener('input', () => setFieldError(editEmailInput, editEmailError, ''));
  editAgeInput.addEventListener('input', () => setFieldError(editAgeInput, editAgeError, ''));
  editStatusSelect.addEventListener('change', () => setFieldError(editStatusSelect, editStatusError, ''));

  retryButton.addEventListener('click', loadUsers);

  loadUsers();
})();