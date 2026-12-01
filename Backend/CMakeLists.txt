cmake_minimum_required(VERSION 3.15)
project(StockFlow C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

include(FetchContent)
set(CROW_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(CROW_BUILD_TESTS OFF CACHE BOOL "" FORCE)
FetchContent_Declare(
  Crow
  GIT_REPOSITORY https://github.com/CrowCpp/Crow.git
  GIT_TAG v1.2.0
)
FetchContent_MakeAvailable(Crow)

find_package(Threads REQUIRED)

add_executable(stockflow
  StockFlow.cpp
  InventoryManager.cpp
  sqlite3.c
)

target_link_libraries(stockflow PRIVATE Crow::Crow Threads::Threads ${CMAKE_DL_LIBS})