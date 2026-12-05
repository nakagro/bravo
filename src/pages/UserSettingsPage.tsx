import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { formatRank } from "../../convex/lib/ranks";
import {
  UserDetailsCard,
  SkillsSelector,
  LoadingState,
  UnauthorizedState,
  PasswordChangeForm,
  NotificationSettings,
  TestEmailButton,
  ForceUpdateButton
} from "../features/userSettings/components";
import { SeasonalToggle } from "@/components/seasonal/SeasonalToggle";

export function UserSettingsPage() {
  // Fetch the current user's data
  const user = useQuery(api.auth.loggedInUser);
  const { hash } = useLocation();
  const loaded = !!user;

  // The Action Centre links to /settings#password. The page renders after the
  // user loads, so scroll once it's there.
  useEffect(() => {
    if (!loaded || !hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loaded, hash]);
  
  // Loading state
  if (user === undefined) {
    return <LoadingState />;
  }
  
  // If user is not found or not logged in
  if (user === null) {
    return <UnauthorizedState />;
  }

  // Format the user's name
  const fullName = user.firstName && user.lastName 
    ? `${user.firstName} ${user.lastName}` 
    : user.name || "Not provided";

  return (
    <div className="space-y-6" data-component="UserSettingsPage">
      <div className="flex justify-between items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">User Settings</h1>
      </div>
      
      <div className="grid grid-cols-1 gap-6">
        {/* Member Details Section */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 transition-colors duration-200">
          <UserDetailsCard 
            fullName={fullName}
            memberNumber={user.memberNumber}
            email={user.email}
            rank={formatRank(user) || undefined}
          />
        </div>
        
        {/* Skills Section */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 transition-colors duration-200">
          <SkillsSelector userId={user._id} />
        </div>
        
        {/* Notification Settings Section */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 transition-colors duration-200">
          <NotificationSettings />
        </div>
        
        {/* Test Email Section */}
        {user.email && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 transition-colors duration-200">
            <TestEmailButton 
              userEmail={user.email}
              userName={fullName}
            />
          </div>
        )}
        
        {/* Password Change Section. The Action Centre links here as #password. */}
        <div id="password" className="scroll-mt-24 bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 transition-colors duration-200">
          <PasswordChangeForm />
        </div>
        
        {/* Appearance Section */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 transition-colors duration-200">
          <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-200 pb-2 border-b border-gray-200 dark:border-gray-700">
            Appearance
          </h2>
          <SeasonalToggle />
        </div>

        {/* App Update Section */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 transition-colors duration-200">
          <ForceUpdateButton />
        </div>
      </div>
    </div>
  );
}


