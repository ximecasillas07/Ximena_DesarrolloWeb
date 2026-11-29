/**
 * Frontend script for 12-ExpressMongoose
 * Handles:
 * - Drivers / Teams view switching (Requirement 7)
 * - Inline on-the-spot editing of drivers (Requirement 6)
 * - Driver deletion
 * - User feedback toasts
 */

const originalRowHTML = {};

function showToast(message, isError = false) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.innerText = message;
  toast.style.borderColor = isError ? "#ef4444" : "#10b981";
  toast.style.display = "block";
  setTimeout(() => {
    toast.style.display = "none";
  }, 3500);
}

// Requirement 7: Toggle button to switch view between Drivers and Teams
function switchView(view) {
  const driversSec = document.getElementById("drivers-section");
  const teamsSec = document.getElementById("teams-section");
  const btnDrivers = document.getElementById("toggle-drivers-btn");
  const btnTeams = document.getElementById("toggle-teams-btn");

  if (view === "teams") {
    driversSec.style.display = "none";
    teamsSec.style.display = "block";
    btnDrivers.classList.remove("active");
    btnTeams.classList.add("active");
    localStorage.setItem("f1_active_view", "teams");
  } else {
    driversSec.style.display = "block";
    teamsSec.style.display = "none";
    btnDrivers.classList.add("active");
    btnTeams.classList.remove("active");
    localStorage.setItem("f1_active_view", "drivers");
  }
}

// Requirement 6: Turn editable values into input fields on the spot
function startEditDriver(driverId) {
  const row = document.getElementById(`driver-row-${driverId}`);
  if (!row) return;

  // Save original HTML in case user cancels
  originalRowHTML[driverId] = row.innerHTML;

  const num = row.dataset.num || "";
  const code = row.dataset.code || "";
  const forename = row.dataset.forename || "";
  const surname = row.dataset.surname || "";
  const dob = row.dataset.dob || "";
  const nationality = row.dataset.nationality || "";
  const team = row.dataset.team || "";
  const url = row.dataset.url || "";

  // Prepare Countries options
  const countries = (window.BACKEND_DATA && window.BACKEND_DATA.countries) || [];
  let countryOptions = countries
    .map(
      (c) =>
        `<option value="${c.code}" ${c.code === nationality ? "selected" : ""}>${c.label} (${c.code})</option>`
    )
    .join("");

  // Prepare Teams options
  const teams = (window.BACKEND_DATA && window.BACKEND_DATA.teams) || [];
  let teamOptions = `<option value="none" ${!team ? "selected" : ""}>-- No Team --</option>`;
  teamOptions += teams
    .map(
      (t) =>
        `<option value="${t.name}" ${t.name.toLowerCase() === (team || "").toLowerCase() ? "selected" : ""}>${t.name}</option>`
    )
    .join("");

  // Replace cells with input elements
  row.innerHTML = `
    <td><input type="number" id="edit-num-${driverId}" class="table-input" style="width: 60px;" value="${num}" required /></td>
    <td><input type="text" id="edit-code-${driverId}" class="table-input" style="width: 60px;" maxlength="3" value="${code}" required /></td>
    <td><input type="text" id="edit-forename-${driverId}" class="table-input" value="${forename}" required /></td>
    <td><input type="text" id="edit-surname-${driverId}" class="table-input" value="${surname}" required /></td>
    <td><input type="date" id="edit-dob-${driverId}" class="table-input" value="${dob}" /></td>
    <td><select id="edit-nation-${driverId}" class="table-select">${countryOptions}</select></td>
    <td><select id="edit-team-${driverId}" class="table-select">${teamOptions}</select></td>
    <td><input type="url" id="edit-url-${driverId}" class="table-input" value="${url}" placeholder="https://..." /></td>
    <td>
      <div class="action-buttons">
        <button type="button" class="btn btn-success btn-sm" onclick="saveDriverEdit('${driverId}')">Save</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="cancelDriverEdit('${driverId}')">Cancel</button>
      </div>
    </td>
  `;
}

function cancelDriverEdit(driverId) {
  const row = document.getElementById(`driver-row-${driverId}`);
  if (row && originalRowHTML[driverId]) {
    row.innerHTML = originalRowHTML[driverId];
    delete originalRowHTML[driverId];
  }
}

async function saveDriverEdit(driverId) {
  const num = document.getElementById(`edit-num-${driverId}`).value;
  const code = document.getElementById(`edit-code-${driverId}`).value;
  const forename = document.getElementById(`edit-forename-${driverId}`).value;
  const surname = document.getElementById(`edit-surname-${driverId}`).value;
  const dob = document.getElementById(`edit-dob-${driverId}`).value;
  const nationality = document.getElementById(`edit-nation-${driverId}`).value;
  const team = document.getElementById(`edit-team-${driverId}`).value;
  const url = document.getElementById(`edit-url-${driverId}`).value;

  const payload = {
    num: parseInt(num, 10),
    code: code.trim().toUpperCase(),
    forename: forename.trim(),
    surname: surname.trim(),
    dob: dob || null,
    nationality: nationality,
    team: team === "none" ? "" : team,
    url: url.trim(),
  };

  try {
    const res = await fetch(`/driver/${driverId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to update driver");
    }

    showToast("Driver updated successfully.");
    // Smooth reload to update views and team counts
    setTimeout(() => {
      window.location.reload();
    }, 400);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteDriver(driverId, driverName) {
  if (!confirm(`Are you sure you want to delete driver ${driverName}?`)) return;

  try {
    const res = await fetch(`/driver/${driverId}`, {
      method: "DELETE",
      headers: { Accept: "application/json" },
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || "Failed to delete driver");
    }

    showToast("Driver deleted successfully.");
    const row = document.getElementById(`driver-row-${driverId}`);
    if (row) {
      row.style.opacity = "0";
      setTimeout(() => row.remove(), 300);
    }
  } catch (err) {
    showToast(err.message, true);
  }
}

// Fill top form when clicking "Fill Form"
function fillFormWithDriver(driverId) {
  const row = document.getElementById(`driver-row-${driverId}`);
  if (!row) return;

  document.getElementById("num").value = row.dataset.num || "";
  document.getElementById("code").value = row.dataset.code || "";
  document.getElementById("name").value = row.dataset.forename || "";
  document.getElementById("lname").value = row.dataset.surname || "";
  document.getElementById("dob").value = row.dataset.dob || "";
  document.getElementById("url").value = row.dataset.url || "";

  const nationSelect = document.getElementById("nation");
  if (nationSelect && row.dataset.nationality) {
    nationSelect.value = row.dataset.nationality;
  }

  const teamSelect = document.getElementById("team");
  if (teamSelect && row.dataset.team) {
    teamSelect.value = row.dataset.team;
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
  showToast("Driver details loaded into form above.");
}

// Restore saved view preference on load
document.addEventListener("DOMContentLoaded", () => {
  const savedView = localStorage.getItem("f1_active_view");
  if (savedView === "teams") {
    switchView("teams");
  }
});
